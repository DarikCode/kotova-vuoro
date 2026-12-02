-- Phase 1, slice 3: assigning cleaners on the week board and publishing the week.
--
-- Planners change visits freely; cleaners only ever see what was published.
-- Publishing copies each visit's cleaner, times and status into published_*
-- columns, and the phone app reads those. `publish_pending` tells the board
-- which visits differ from what the cleaners have seen.

alter table public.visits
  add column override_reason text check (char_length(override_reason) <= 300),
  add column published_cleaner_id uuid,
  add column published_starts_at timestamptz,
  add column published_ends_at timestamptz,
  add column published_status text check (published_status in ('planned', 'cancelled')),
  add foreign key (company_id, published_cleaner_id) references public.memberships (company_id, user_id)
    on delete set null (published_cleaner_id);

alter table public.visits add column publish_pending boolean generated always as (
  (cleaner_id is not null or published_cleaner_id is not null)
  and (cleaner_id, starts_at, ends_at, status) is distinct from (published_cleaner_id, published_starts_at, published_ends_at, published_status)
) stored;

create index visits_published_cleaner_idx on public.visits (published_cleaner_id, published_starts_at) where published_cleaner_id is not null;

grant update (override_reason) on public.visits to authenticated;

-- A visit counts as hand-edited only when its time, length or site changes
-- (choosing a cleaner or cancelling does not), and never when the system
-- itself reschedules it from a changed agreement. Only cleaners can be given
-- visits.
create or replace function private.visit_before_write() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_tz text;
begin
  select time_zone into v_tz from public.companies where id = new.company_id;
  new.on_date := (new.starts_at at time zone v_tz)::date;
  new.ends_at := new.starts_at + make_interval(mins => new.duration_min);
  if new.cleaner_id is not null
     and (tg_op = 'INSERT' or new.cleaner_id is distinct from old.cleaner_id)
     and not exists (
       select 1 from public.memberships m
       where m.company_id = new.company_id and m.user_id = new.cleaner_id and 'cleaner' = any (m.roles)
     ) then
    perform private.fail('not_a_cleaner');
  end if;
  if tg_op = 'UPDATE' then
    new.updated_at := now();
    if coalesce(current_setting('vuorokone.rescheduling', true), '') <> 'on'
       and (new.starts_at, new.duration_min, new.site_id) is distinct from (old.starts_at, old.duration_min, old.site_id) then
      new.detached := true;
    end if;
  end if;
  return new;
end;
$$;

-- After an agreement changes (or ends): upcoming visits nobody edited by hand
-- follow the new pattern. A visit whose date still fits keeps its cleaner and
-- just moves to the new time; dates that no longer fit are removed; new
-- dates are created. Returns how many planned visits the agreement now has
-- in the next four weeks.
create or replace function public.apply_agreement_changes(p_agreement uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  a public.agreements;
  v_today date;
  v_tz text;
  v_site_active boolean;
begin
  select * into a from public.agreements where id = p_agreement;
  if not found or not private.can_plan(a.company_id) then perform private.fail('not_found'); end if;
  v_today := private.today(a.company_id);
  select time_zone into v_tz from public.companies where id = a.company_id;
  select s.archived_at is null and c.archived_at is null into v_site_active
  from public.sites s join public.customers c on c.id = s.customer_id where s.id = a.site_id;

  delete from public.visits
  where agreement_id = a.id and on_date > v_today and not detached
    and (a.archived_at is not null or not v_site_active or not private.occurs_on(a, occurrence_on));

  perform set_config('vuorokone.rescheduling', 'on', true);
  update public.visits
  set starts_at = (occurrence_on + make_interval(mins => a.start_min)) at time zone v_tz,
      duration_min = a.duration_min,
      cleaner_id = coalesce(cleaner_id, a.default_cleaner_id)
  where agreement_id = a.id and on_date > v_today and not detached;
  perform set_config('vuorokone.rescheduling', 'off', true);

  perform private.generate_visits(a.company_id, v_today + 1, v_today + 28);
  return (select count(*) from public.visits where agreement_id = a.id and on_date > v_today and status = 'planned');
end;
$$;

-- Publishes every changed visit from Monday to Sunday. Returns how many.
create function public.publish_week(p_company uuid, p_monday date) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_count integer;
begin
  if not private.can_plan(p_company) then perform private.fail('not_allowed'); end if;
  if p_monday is null or extract(isodow from p_monday) <> 1 then perform private.fail('invalid_input'); end if;
  update public.visits
  set published_at = now(),
      published_cleaner_id = cleaner_id,
      published_starts_at = starts_at,
      published_ends_at = ends_at,
      published_status = status
  where company_id = p_company and on_date between p_monday and p_monday + 6 and publish_pending;
  get diagnostics v_count = row_count;
  if v_count > 0 then
    perform private.log(p_company, 'week.published', extract(week from p_monday)::text, jsonb_build_object('visits', v_count));
  end if;
  return v_count;
end;
$$;

-- The signed-in cleaner's published visits between two dates, with what they
-- need to find the place. Door codes stay with the office for now.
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
  site_notes text
)
language sql stable security definer set search_path = '' as $$
  select v.id, v.published_starts_at, v.published_ends_at, v.published_status,
         c.name, s.address, s.postal_code, s.city, ar.name, s.checklist, s.notes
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

revoke all on function public.publish_week(uuid, date), public.my_visits(uuid, date, date) from public, anon;
grant execute on function public.publish_week(uuid, date), public.my_visits(uuid, date, date) to authenticated;

-- Cleaners read their published visits through my_visits(); the table itself
-- is for the office.
drop policy "office and own published visits" on public.visits;
create policy "office reads visits" on public.visits for select to authenticated using (private.is_office(company_id));
