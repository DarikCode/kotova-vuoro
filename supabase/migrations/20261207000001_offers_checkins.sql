-- Phase 2, slice 2: offering a visit to several cleaners (the first to
-- accept gets it) and checking in and out of visits.
--
-- An offer is open for a set time (15 minutes by default). Accepting locks
-- the visit row, so when two people tap "Otan" at once exactly one wins and
-- the other is told someone was quicker. The database checks the rules again
-- at that moment: an offer never lets anyone break them.

create table public.offers (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  visit_id uuid not null,
  cleaner_id uuid not null,
  status text not null default 'open' check (status in ('open', 'accepted', 'declined', 'filled', 'withdrawn')),
  sent_at timestamptz not null default now(),
  expires_at timestamptz not null,
  answered_at timestamptz,
  sent_by uuid,
  unique (company_id, id),
  check (expires_at > sent_at),
  foreign key (company_id, visit_id) references public.visits (company_id, id) on delete cascade,
  foreign key (company_id, cleaner_id) references public.memberships (company_id, user_id) on delete cascade
);
create unique index offers_one_open on public.offers (visit_id, cleaner_id) where status = 'open';
create index offers_cleaner_idx on public.offers (cleaner_id, status);
create index offers_visit_idx on public.offers (visit_id);

alter table public.offers enable row level security;
revoke all on public.offers from anon, authenticated;
grant select on public.offers to authenticated;
create policy "office and the cleaner read offers" on public.offers for select to authenticated
  using (private.is_office(company_id) or cleaner_id = (select auth.uid()));

alter table public.visits
  add column checked_in_at timestamptz,
  add column checked_out_at timestamptz,
  add check (checked_out_at is null or (checked_in_at is not null and checked_out_at >= checked_in_at));

-- When a visit gets a cleaner some other way, or is cancelled, its open
-- offers close.
create function private.visit_close_offers() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'cancelled' and old.status <> 'cancelled' then
    update public.offers set status = 'withdrawn', answered_at = now() where visit_id = new.id and status = 'open';
  elsif new.cleaner_id is not null and old.cleaner_id is null then
    update public.offers set status = 'filled', answered_at = now()
    where visit_id = new.id and status = 'open' and cleaner_id <> new.cleaner_id;
  end if;
  return null;
end;
$$;
create trigger visits_close_offers after update of cleaner_id, status on public.visits
  for each row execute function private.visit_close_offers();

-- --------------------------------------------------------------------------
-- Office
-- --------------------------------------------------------------------------

-- Offers a visit that has no cleaner to up to three people who fit it
-- without bending any rule. Returns how many offers were sent.
create function public.offer_visit(p_visit uuid, p_cleaners uuid[], p_minutes integer default 15) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v public.visits;
  c uuid;
  v_count integer := 0;
begin
  select * into v from public.visits where id = p_visit;
  if not found or not private.can_plan(v.company_id) then perform private.fail('not_found'); end if;
  if v.status <> 'planned' or v.cleaner_id is not null or v.ends_at <= now() then perform private.fail('offer_closed'); end if;
  if p_cleaners is null or cardinality(p_cleaners) = 0 or cardinality(p_cleaners) > 3 or p_minutes not between 5 and 120 then
    perform private.fail('invalid_input');
  end if;
  foreach c in array p_cleaners loop
    if not exists (select 1 from public.memberships where company_id = v.company_id and user_id = c and 'cleaner' = any (roles)) then
      perform private.fail('not_a_cleaner');
    end if;
    if cardinality(private.assignment_problems(v.company_id, v.id, v.site_id, c, v.on_date, v.starts_at, v.ends_at, v.duration_min)) > 0 then
      perform private.fail('rule_broken');
    end if;
    insert into public.offers (company_id, visit_id, cleaner_id, expires_at, sent_by)
    values (v.company_id, v.id, c, now() + make_interval(mins => p_minutes), (select auth.uid()))
    on conflict (visit_id, cleaner_id) where status = 'open' do nothing;
    if found then v_count := v_count + 1; end if;
  end loop;
  perform private.log(v.company_id, 'visit.offered', (select cu.name from public.customers cu join public.sites s on s.customer_id = cu.id where s.id = v.site_id),
                      jsonb_build_object('visit', v.id, 'offers', v_count));
  return v_count;
end;
$$;

create function public.withdraw_offers(p_visit uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_company uuid;
  v_count integer;
begin
  select company_id into v_company from public.visits where id = p_visit;
  if v_company is null or not private.can_plan(v_company) then perform private.fail('not_found'); end if;
  update public.offers set status = 'withdrawn', answered_at = now() where visit_id = p_visit and status = 'open';
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- --------------------------------------------------------------------------
-- Cleaner
-- --------------------------------------------------------------------------

-- Accepting an offer. Returns 'accepted', 'taken' (someone was quicker or the
-- visit changed), 'expired', or 'unfit' (the rules no longer allow it, for
-- example after another visit was added).
create function public.accept_offer(p_offer uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  o public.offers;
  v public.visits;
begin
  select * into o from public.offers where id = p_offer and cleaner_id = (select auth.uid()) for update;
  if not found then perform private.fail('not_found'); end if;
  if o.status <> 'open' then
    return case when o.status = 'filled' then 'taken' else 'expired' end;
  end if;
  if o.expires_at <= now() then
    return 'expired';
  end if;

  -- One accept at a time per visit: whoever locks the row first wins.
  select * into v from public.visits where id = o.visit_id for update;
  if v.cleaner_id is not null or v.status <> 'planned' then
    update public.offers set status = 'filled', answered_at = now() where id = o.id;
    return 'taken';
  end if;
  if cardinality(private.assignment_problems(v.company_id, v.id, v.site_id, o.cleaner_id, v.on_date, v.starts_at, v.ends_at, v.duration_min)) > 0 then
    return 'unfit';
  end if;

  update public.offers set status = 'accepted', answered_at = now() where id = o.id;
  update public.visits
  set cleaner_id = o.cleaner_id,
      override_reason = null,
      previous_cleaner_id = coalesce(previous_cleaner_id, v.cleaner_id)
  where id = v.id;
  update public.visits
  set published_at = now(),
      published_cleaner_id = cleaner_id,
      published_starts_at = starts_at,
      published_ends_at = ends_at,
      published_status = status
  where id = v.id;
  perform private.log(v.company_id, 'offer.accepted', (select display_name from public.profiles where id = o.cleaner_id),
                      jsonb_build_object('visit', v.id));
  return 'accepted';
end;
$$;

create function public.decline_offer(p_offer uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.offers set status = 'declined', answered_at = now()
  where id = p_offer and cleaner_id = (select auth.uid()) and status = 'open';
  if not found then perform private.fail('offer_closed'); end if;
end;
$$;

-- The signed-in cleaner's open offers, with what they need to decide.
create function public.my_offers(p_company uuid)
returns table (
  id uuid,
  expires_at timestamptz,
  visit_id uuid,
  starts_at timestamptz,
  ends_at timestamptz,
  customer_name text,
  address text,
  area_name text
)
language sql stable security definer set search_path = '' as $$
  select o.id, o.expires_at, v.id, v.starts_at, v.ends_at, c.name, s.address, ar.name
  from public.offers o
  join public.visits v on v.id = o.visit_id
  join public.sites s on s.id = v.site_id
  join public.customers c on c.id = s.customer_id
  left join public.areas ar on ar.id = s.area_id
  where o.company_id = p_company and o.cleaner_id = (select auth.uid()) and o.status = 'open' and o.expires_at > now()
    and v.cleaner_id is null and v.status = 'planned'
  order by v.starts_at;
$$;

-- Checking in and out of one's own published visit today.
create function public.check_in(p_visit uuid) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  v public.visits;
begin
  select * into v from public.visits where id = p_visit and published_cleaner_id = (select auth.uid()) for update;
  if not found or v.published_status is distinct from 'planned' then perform private.fail('not_found'); end if;
  if v.on_date <> private.today(v.company_id) then perform private.fail('not_today'); end if;
  if v.checked_in_at is null then
    perform set_config('vuorokone.rescheduling', 'on', true);
    update public.visits set checked_in_at = now() where id = v.id;
    perform set_config('vuorokone.rescheduling', 'off', true);
    return now();
  end if;
  return v.checked_in_at;
end;
$$;

create function public.check_out(p_visit uuid) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  v public.visits;
begin
  select * into v from public.visits where id = p_visit and published_cleaner_id = (select auth.uid()) for update;
  if not found then perform private.fail('not_found'); end if;
  if v.checked_in_at is null then perform private.fail('not_checked_in'); end if;
  if v.checked_out_at is null then
    perform set_config('vuorokone.rescheduling', 'on', true);
    update public.visits set checked_out_at = now() where id = v.id;
    perform set_config('vuorokone.rescheduling', 'off', true);
    return now();
  end if;
  return v.checked_out_at;
end;
$$;

-- my_visits now also says whether the visit is started or done.
drop function public.my_visits(uuid, date, date);
create function public.my_visits(p_company uuid, p_from date, p_to date)
returns table (
  id uuid,
  starts_at timestamptz,
  ends_at timestamptz,
  status text,
  customer_name text,
  address text,
  postal_code text,
  city text,
  area_name text,
  checklist text,
  site_notes text,
  checked_in_at timestamptz,
  checked_out_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  select v.id, v.published_starts_at, v.published_ends_at, v.published_status,
         c.name, s.address, s.postal_code, s.city, ar.name, s.checklist, s.notes,
         v.checked_in_at, v.checked_out_at
  from public.visits v
  join public.companies co on co.id = v.company_id
  join public.sites s on s.id = v.site_id
  join public.customers c on c.id = s.customer_id
  left join public.areas ar on ar.id = s.area_id
  where v.company_id = p_company
    and v.published_cleaner_id = (select auth.uid())
    and private.is_member(p_company)
    and (v.published_starts_at at time zone co.time_zone)::date between p_from and p_to
  order by v.published_starts_at;
$$;

revoke all on function public.offer_visit(uuid, uuid[], integer), public.withdraw_offers(uuid), public.accept_offer(uuid),
  public.decline_offer(uuid), public.my_offers(uuid), public.check_in(uuid), public.check_out(uuid),
  public.my_visits(uuid, date, date) from public, anon;
grant execute on function public.offer_visit(uuid, uuid[], integer), public.withdraw_offers(uuid), public.accept_offer(uuid),
  public.decline_offer(uuid), public.my_offers(uuid), public.check_in(uuid), public.check_out(uuid),
  public.my_visits(uuid, date, date) to authenticated;
revoke all on function private.visit_close_offers() from public;
