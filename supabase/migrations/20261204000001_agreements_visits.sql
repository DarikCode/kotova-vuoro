-- Phase 1, slice 2: service agreements and the visits they generate.
--
-- An agreement says how often a site is cleaned ("every Tuesday at 08:00,
-- 2 h"). The database turns agreements into visits four weeks ahead and tops
-- them up every night. Generation is idempotent (one visit per agreement and
-- occurrence date) and never touches a visit someone edited by hand.
-- Times are stored as UTC instants computed from the company's time zone, so
-- a visit at 08:00 stays at 08:00 across daylight-saving changes.

create extension if not exists pg_cron with schema pg_catalog;

-- --------------------------------------------------------------------------
-- Agreements
-- --------------------------------------------------------------------------
create table public.agreements (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  site_id uuid not null,
  kind text not null check (kind in ('weekly', 'monthly')),
  interval_weeks smallint not null default 1 check (interval_weeks between 1 and 8),
  weekdays smallint[] not null default '{}' check (weekdays <@ '{1,2,3,4,5,6,7}'::smallint[]),
  nth smallint check (nth in (1, 2, 3, 4, -1)),
  weekday smallint check (weekday between 1 and 7),
  start_min integer not null check (start_min between 0 and 1439),
  duration_min integer not null check (duration_min between 15 and 720),
  default_cleaner_id uuid,
  starts_on date not null,
  ends_on date,
  notes text check (char_length(notes) <= 500),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, id),
  check ((kind = 'weekly' and cardinality(weekdays) > 0) or (kind = 'monthly' and nth is not null and weekday is not null)),
  check (ends_on is null or ends_on >= starts_on),
  foreign key (company_id, site_id) references public.sites (company_id, id) on delete cascade,
  foreign key (company_id, default_cleaner_id) references public.memberships (company_id, user_id) on delete set null (default_cleaner_id)
);
create index agreements_site_idx on public.agreements (site_id);
create trigger agreements_touch before update on public.agreements for each row execute function private.touch();

-- --------------------------------------------------------------------------
-- Visits
-- --------------------------------------------------------------------------
create table public.visits (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  site_id uuid not null,
  agreement_id uuid,
  -- The agreement date this visit was generated for (null for one-off visits).
  -- Stays the same if the visit is later moved, so it is never generated twice.
  occurrence_on date,
  -- Calendar day of starts_at in the company's time zone (kept in step by a trigger).
  on_date date not null default current_date,
  starts_at timestamptz not null,
  duration_min integer not null check (duration_min between 15 and 720),
  ends_at timestamptz not null default now(), -- starts_at + duration_min (kept in step by a trigger)
  cleaner_id uuid,
  status text not null default 'planned' check (status in ('planned', 'cancelled')),
  published_at timestamptz,
  -- Set when someone changes the visit by hand; generation then leaves it alone.
  detached boolean not null default false,
  notes text check (char_length(notes) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, id),
  check ((agreement_id is null) = (occurrence_on is null)),
  foreign key (company_id, site_id) references public.sites (company_id, id) on delete cascade,
  foreign key (company_id, agreement_id) references public.agreements (company_id, id) on delete cascade,
  foreign key (company_id, cleaner_id) references public.memberships (company_id, user_id) on delete set null (cleaner_id)
);
create unique index visits_one_per_occurrence on public.visits (agreement_id, occurrence_on) where agreement_id is not null;
create index visits_company_day_idx on public.visits (company_id, on_date);
create index visits_cleaner_day_idx on public.visits (cleaner_id, on_date) where cleaner_id is not null;

create function private.visit_before_write() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_tz text;
begin
  select time_zone into v_tz from public.companies where id = new.company_id;
  new.on_date := (new.starts_at at time zone v_tz)::date;
  new.ends_at := new.starts_at + make_interval(mins => new.duration_min);
  if tg_op = 'UPDATE' then
    new.updated_at := now();
    if (new.starts_at, new.duration_min, new.cleaner_id, new.status, new.site_id)
       is distinct from (old.starts_at, old.duration_min, old.cleaner_id, old.status, old.site_id) then
      new.detached := true;
    end if;
  end if;
  return new;
end;
$$;
create trigger visits_before_write before insert or update on public.visits
  for each row execute function private.visit_before_write();

-- --------------------------------------------------------------------------
-- The recurrence rule (same as src/lib/recurrence.ts)
-- --------------------------------------------------------------------------
create function private.occurs_on(a public.agreements, d date) returns boolean
language sql immutable set search_path = '' as $$
  select
    d >= a.starts_on
    and (a.ends_on is null or d <= a.ends_on)
    and case a.kind
      when 'weekly' then
        extract(isodow from d)::smallint = any (a.weekdays)
        and (((d - (extract(isodow from d)::int - 1)) - (a.starts_on - (extract(isodow from a.starts_on)::int - 1))) / 7)
            % a.interval_weeks = 0
      else
        extract(isodow from d)::smallint = a.weekday
        and case
          when a.nth = -1 then extract(month from d + 7) <> extract(month from d)
          else ceil(extract(day from d) / 7.0)::int = a.nth
        end
    end;
$$;

-- Creates missing visits for active agreements between two dates (both
-- included). Returns how many were created.
create function private.generate_visits(p_company uuid, p_from date, p_to date) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_tz text;
  v_count integer;
begin
  select time_zone into v_tz from public.companies where id = p_company;
  if v_tz is null then return 0; end if;

  insert into public.visits (company_id, site_id, agreement_id, occurrence_on, on_date, starts_at, duration_min, cleaner_id)
  select a.company_id, a.site_id, a.id, d::date, d::date,
         (d::date + make_interval(mins => a.start_min)) at time zone v_tz,
         a.duration_min, a.default_cleaner_id
  from public.agreements a
  join public.sites s on s.id = a.site_id and s.archived_at is null
  join public.customers c on c.id = s.customer_id and c.archived_at is null
  cross join lateral generate_series(greatest(p_from, a.starts_on), least(p_to, coalesce(a.ends_on, p_to)), interval '1 day') d
  where a.company_id = p_company
    and a.archived_at is null
    and private.occurs_on(a, d::date)
  on conflict (agreement_id, occurrence_on) where agreement_id is not null do nothing;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

create function private.today(p_company uuid) returns date
language sql stable security definer set search_path = '' as $$
  select (now() at time zone time_zone)::date from public.companies where id = p_company;
$$;

-- Nightly: keep every company's next four weeks filled.
create function private.generate_all() returns void
language plpgsql security definer set search_path = '' as $$
declare
  c record;
begin
  for c in select id from public.companies loop
    perform private.generate_visits(c.id, private.today(c.id), private.today(c.id) + 27);
  end loop;
end;
$$;

select cron.schedule('vuorokone-generate-visits', '15 1 * * *', 'select private.generate_all()');

-- --------------------------------------------------------------------------
-- Actions
-- --------------------------------------------------------------------------

-- Fills the next p_weeks weeks now (the planner's "Create visits" button).
create function public.generate_visits(p_company uuid, p_weeks integer default 4) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_count integer;
begin
  if not private.can_plan(p_company) then perform private.fail('not_allowed'); end if;
  if p_weeks < 1 or p_weeks > 12 then perform private.fail('invalid_input'); end if;
  v_count := private.generate_visits(p_company, private.today(p_company), private.today(p_company) + p_weeks * 7 - 1);
  if v_count > 0 then perform private.log(p_company, 'visits.generated', v_count::text); end if;
  return v_count;
end;
$$;

-- After an agreement changes (or is archived): its future visits that nobody
-- edited by hand are recreated from the new pattern. Returns how many visits
-- the agreement now has in the next four weeks.
create function public.apply_agreement_changes(p_agreement uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  a public.agreements;
  v_today date;
begin
  select * into a from public.agreements where id = p_agreement;
  if not found or not private.can_plan(a.company_id) then perform private.fail('not_found'); end if;
  v_today := private.today(a.company_id);
  delete from public.visits
  where agreement_id = a.id and on_date > v_today and not detached;
  perform private.generate_visits(a.company_id, v_today + 1, v_today + 28);
  return (select count(*) from public.visits where agreement_id = a.id and on_date > v_today and status = 'planned');
end;
$$;

revoke all on function private.occurs_on(public.agreements, date), private.generate_visits(uuid, date, date),
  private.today(uuid), private.generate_all(), private.visit_before_write() from public;
revoke all on function public.generate_visits(uuid, integer), public.apply_agreement_changes(uuid) from public, anon;
grant execute on function public.generate_visits(uuid, integer), public.apply_agreement_changes(uuid) to authenticated;

-- --------------------------------------------------------------------------
-- Activity log for agreements
-- --------------------------------------------------------------------------
create function private.log_agreement() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_action text;
begin
  if tg_op = 'INSERT' then
    v_action := 'created';
  elsif new.archived_at is not null and old.archived_at is null then
    v_action := 'archived';
  else
    v_action := 'updated';
  end if;
  perform private.log(new.company_id, 'agreement.' || v_action, (select address from public.sites where id = new.site_id));
  return new;
end;
$$;
create trigger agreements_log after insert or update on public.agreements
  for each row execute function private.log_agreement();
revoke all on function private.log_agreement() from public;

-- --------------------------------------------------------------------------
-- Row-level security
-- --------------------------------------------------------------------------
alter table public.agreements enable row level security;
alter table public.visits enable row level security;
revoke all on public.agreements, public.visits from anon, authenticated;
grant select, insert, update on public.agreements to authenticated;
grant select on public.visits to authenticated;
grant insert (company_id, site_id, starts_at, duration_min, cleaner_id, status, notes),
      update (site_id, starts_at, duration_min, cleaner_id, status, notes) on public.visits to authenticated;

create policy "office reads agreements" on public.agreements for select to authenticated using (private.is_office(company_id));
create policy "planners add agreements" on public.agreements for insert to authenticated with check (private.can_plan(company_id));
create policy "planners edit agreements" on public.agreements for update to authenticated
  using (private.can_plan(company_id)) with check (private.can_plan(company_id));

-- The office sees every visit; a cleaner sees their own visits once published.
create policy "office and own published visits" on public.visits for select to authenticated
  using (private.is_office(company_id) or (cleaner_id = (select auth.uid()) and published_at is not null));
create policy "planners add one-off visits" on public.visits for insert to authenticated with check (private.can_plan(company_id));
create policy "planners edit visits" on public.visits for update to authenticated
  using (private.can_plan(company_id)) with check (private.can_plan(company_id));
