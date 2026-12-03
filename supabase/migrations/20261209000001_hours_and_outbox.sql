-- Phase 3, part 1: hours and the customer outbox.
--
-- Hours: worked time comes from check-in and check-out. When a cleaner forgot
-- to check out (or checked in late), a supervisor, admin or owner corrects
-- the times with a written reason; the correction is kept on the visit and
-- logged.
--
-- Outbox: when a change to a visit the customer already knew about is
-- published (moved, cancelled, or a home customer's cleaner changed), a
-- notice is drafted for the customer. The app never sends anything itself:
-- the office opens the draft in its own phone or email, sends it, and marks
-- it sent (or not needed). One open notice per visit: later changes update
-- it, and a change that is undone removes it.

-- ---------------------------------------------------------------------------
-- Corrected times
-- ---------------------------------------------------------------------------

alter table public.visits
  add column times_fixed_by uuid references public.profiles (id) on delete set null,
  add column times_fixed_reason text check (char_length(times_fixed_reason) <= 300);

create function public.fix_visit_times(p_visit uuid, p_in timestamptz, p_out timestamptz, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v public.visits;
begin
  select * into v from public.visits where id = p_visit;
  if not found or not private.has_any_role(v.company_id, '{owner,admin,supervisor}') then perform private.fail('not_allowed'); end if;
  if v.cleaner_id is null or v.status <> 'planned' then perform private.fail('invalid_input'); end if;
  if p_in is null or p_out is null or p_out <= p_in or p_out - p_in > interval '16 hours' or p_out > now() + interval '5 minutes' then
    perform private.fail('invalid_input');
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 5 then perform private.fail('reason_required'); end if;

  update public.visits
  set checked_in_at = p_in, checked_out_at = p_out, times_fixed_by = auth.uid(), times_fixed_reason = btrim(p_reason)
  where id = v.id;
  perform private.log(v.company_id, 'visit.times_fixed', to_char(v.on_date, 'DD.MM.YYYY'),
    jsonb_build_object('visit', v.id, 'reason', btrim(p_reason)));
end;
$$;

-- ---------------------------------------------------------------------------
-- Customer notices
-- ---------------------------------------------------------------------------

create table public.customer_notices (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  visit_id uuid not null,
  customer_id uuid not null,
  kind text not null check (kind in ('moved', 'cancelled', 'cleaner_changed')),
  -- What the customer was told before, and what is true now.
  old_starts_at timestamptz not null,
  old_ends_at timestamptz not null,
  new_starts_at timestamptz not null,
  new_ends_at timestamptz not null,
  old_cleaner_id uuid references public.profiles (id) on delete set null,
  -- The new cleaner's first name only (for "cleaner_changed").
  new_cleaner_name text,
  address text not null,
  status text not null default 'open' check (status in ('open', 'sent', 'dismissed')),
  -- The text as the office edited it; null means the template text.
  body text check (char_length(body) <= 1000),
  handled_at timestamptz,
  handled_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (company_id, visit_id) references public.visits (company_id, id) on delete cascade,
  foreign key (company_id, customer_id) references public.customers (company_id, id) on delete cascade
);
create unique index customer_notices_one_open on public.customer_notices (visit_id) where status = 'open';
create index customer_notices_company_idx on public.customer_notices (company_id, status, created_at desc);

alter table public.customer_notices enable row level security;
revoke all on public.customer_notices from anon, authenticated;
grant select on public.customer_notices to authenticated;
create policy "office reads notices" on public.customer_notices for select to authenticated using (private.is_office(company_id));

-- Runs whenever a visit is published (every publishing path sets published_at).
create function private.draft_customer_notice() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_customer public.customers;
  v_address text;
  v_open public.customer_notices;
  v_old_start timestamptz;
  v_old_end timestamptz;
  v_old_cleaner uuid;
  v_old_status text;
  v_kind text;
  v_name text;
begin
  -- Only changes to something the customer already knew about; the first
  -- publication is the normal schedule.
  if old.published_at is null then return new; end if;

  select c.* into v_customer from public.sites s join public.customers c on c.id = s.customer_id where s.id = new.site_id;
  select address into v_address from public.sites where id = new.site_id;
  if v_customer.notice_channel = 'none' then return new; end if;

  select * into v_open from public.customer_notices where visit_id = new.id and status = 'open';
  -- Compare with what the customer was told last: the open notice's "before",
  -- or the previous publication.
  if found then
    v_old_start := v_open.old_starts_at;
    v_old_end := v_open.old_ends_at;
    v_old_cleaner := v_open.old_cleaner_id;
    v_old_status := 'planned';
  else
    if old.published_starts_at is null or old.published_starts_at < now() then return new; end if;
    v_old_start := old.published_starts_at;
    v_old_end := old.published_ends_at;
    v_old_cleaner := old.published_cleaner_id;
    v_old_status := old.published_status;
  end if;

  if new.published_status = 'cancelled' and coalesce(v_old_status, 'planned') = 'planned' then
    v_kind := 'cancelled';
  elsif (new.published_starts_at, new.published_ends_at) is distinct from (v_old_start, v_old_end) then
    v_kind := 'moved';
  elsif v_customer.kind = 'home' and new.published_status = 'planned' and new.published_cleaner_id is not null
        and v_old_cleaner is not null and new.published_cleaner_id <> v_old_cleaner then
    v_kind := 'cleaner_changed';
  else
    v_kind := null;
  end if;

  if new.published_cleaner_id is not null then
    select split_part(btrim(display_name), ' ', 1) into v_name from public.profiles where id = new.published_cleaner_id;
  end if;

  if v_kind is null then
    -- Back to what the customer was told: nothing to say any more.
    if v_open.id is not null then delete from public.customer_notices where id = v_open.id; end if;
    return new;
  end if;

  if v_open.id is not null then
    update public.customer_notices
    set kind = v_kind, new_starts_at = new.published_starts_at, new_ends_at = new.published_ends_at,
        new_cleaner_name = v_name, address = v_address, body = null, updated_at = now()
    where id = v_open.id;
  else
    insert into public.customer_notices (company_id, visit_id, customer_id, kind, old_starts_at, old_ends_at, old_cleaner_id,
                                         new_starts_at, new_ends_at, new_cleaner_name, address)
    values (new.company_id, new.id, v_customer.id, v_kind, v_old_start, v_old_end, v_old_cleaner,
            new.published_starts_at, new.published_ends_at, v_name, v_address);
  end if;
  return new;
end;
$$;

create trigger visits_draft_customer_notice after update of published_at on public.visits
  for each row execute function private.draft_customer_notice();

-- The office marks a notice sent or not needed, optionally saving the text it sent.
create function public.handle_notice(p_notice uuid, p_status text, p_body text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  n public.customer_notices;
begin
  select * into n from public.customer_notices where id = p_notice;
  if not found or not private.can_plan(n.company_id) then perform private.fail('not_found'); end if;
  if p_status not in ('sent', 'dismissed', 'open') then perform private.fail('invalid_input'); end if;
  if char_length(coalesce(p_body, '')) > 1000 then perform private.fail('invalid_input'); end if;
  -- Reopening is only for undoing a mistake while no newer notice exists.
  if p_status = 'open' and n.status <> 'open'
     and exists (select 1 from public.customer_notices where visit_id = n.visit_id and status = 'open') then
    perform private.fail('not_open');
  end if;
  update public.customer_notices
  set status = p_status,
      body = coalesce(nullif(btrim(p_body), ''), body),
      handled_at = case when p_status = 'open' then null else now() end,
      handled_by = case when p_status = 'open' then null else auth.uid() end,
      updated_at = now()
  where id = n.id;
end;
$$;

revoke all on function private.draft_customer_notice() from public, anon, authenticated;
revoke all on function public.fix_visit_times(uuid, timestamptz, timestamptz, text), public.handle_notice(uuid, text, text) from public, anon;
grant execute on function public.fix_visit_times(uuid, timestamptz, timestamptz, text), public.handle_notice(uuid, text, text) to authenticated;
