-- Phase 2, slice 1: the database enforces the assignment rules, absences
-- (sick days) free up a cleaner's visits, and single visits can be published
-- straight away for same-day changes.
--
-- The rules are the same as src/lib/assign.ts. Hard rules can never be
-- broken: missing skill, blocked by the customer, not employed, away, or a
-- clash with another visit (travel included). Soft rules (weekly and daily
-- limits, 11 hours of rest) need a written reason on the visit.

-- --------------------------------------------------------------------------
-- Absences
-- --------------------------------------------------------------------------
-- Only the dates: Vuorokone never asks or stores why someone is away.
create table public.absences (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  user_id uuid not null,
  starts_on date not null,
  ends_on date not null,
  reported_by uuid,
  created_at timestamptz not null default now(),
  unique (company_id, id),
  check (ends_on >= starts_on and ends_on - starts_on <= 60),
  foreign key (company_id, user_id) references public.memberships (company_id, user_id) on delete cascade
);
create index absences_user_idx on public.absences (company_id, user_id, starts_on);

alter table public.absences enable row level security;
revoke all on public.absences from anon, authenticated;
grant select on public.absences to authenticated;
create policy "office and self read absences" on public.absences for select to authenticated
  using (private.is_office(company_id) or user_id = (select auth.uid()));

-- Who had the visit before an absence freed it up.
alter table public.visits
  add column previous_cleaner_id uuid,
  add foreign key (company_id, previous_cleaner_id) references public.memberships (company_id, user_id)
    on delete set null (previous_cleaner_id);

-- --------------------------------------------------------------------------
-- The rules
-- --------------------------------------------------------------------------
-- Minutes between two areas: the entered time, 20 between areas nobody has
-- entered yet, nothing within one area.
create function private.travel_min(p_company uuid, p_from uuid, p_to uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select case
    when p_from is null or p_to is null then case when p_from is not distinct from p_to then 0 else 20 end
    when p_from = p_to then 0
    else coalesce((select minutes from public.travel_times where company_id = p_company and from_area = p_from and to_area = p_to), 20)
  end;
$$;

create function private.is_away(p_company uuid, p_user uuid, p_day date) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.absences where company_id = p_company and user_id = p_user and p_day between starts_on and ends_on);
$$;

-- Everything that speaks against giving a visit to a cleaner, as rule codes.
create function private.assignment_problems(
  p_company uuid, p_visit uuid, p_site uuid, p_cleaner uuid, p_on_date date, p_start timestamptz, p_end timestamptz, p_duration integer
) returns text[]
language plpgsql stable security definer set search_path = '' as $$
declare
  problems text[] := '{}';
  v_area uuid;
  v_monday date := date_trunc('week', p_on_date)::date;
  wp public.worker_profiles;
  v_week integer;
  v_day integer;
  v_first timestamptz;
  v_last timestamptz;
  v_prev_end timestamptz;
  v_next_start timestamptz;
begin
  select area_id into v_area from public.sites where id = p_site;
  select * into wp from public.worker_profiles where company_id = p_company and user_id = p_cleaner;

  if exists (
    select 1 from public.site_skills ss
    where ss.site_id = p_site
      and not exists (select 1 from public.worker_skills ws where ws.company_id = p_company and ws.user_id = p_cleaner and ws.skill_id = ss.skill_id)
  ) then
    problems := problems || 'SKILL'::text;
  end if;
  if exists (select 1 from public.site_people where site_id = p_site and user_id = p_cleaner and kind = 'blocked') then
    problems := problems || 'BLOCKED'::text;
  end if;
  if (wp.employment_start is not null and p_on_date < wp.employment_start)
     or (wp.employment_end is not null and p_on_date > wp.employment_end) then
    problems := problems || 'EMPLOYMENT'::text;
  end if;
  if private.is_away(p_company, p_cleaner, p_on_date) then
    problems := problems || 'ABSENT'::text;
  end if;
  if exists (
    select 1
    from public.visits o
    join public.sites os on os.id = o.site_id
    where o.company_id = p_company and o.cleaner_id = p_cleaner and o.status = 'planned'
      and o.id is distinct from p_visit
      and o.on_date between p_on_date - 1 and p_on_date + 1
      and case
        when o.starts_at <= p_start then p_start - o.ends_at < make_interval(mins => private.travel_min(p_company, os.area_id, v_area))
        else o.starts_at - p_end < make_interval(mins => private.travel_min(p_company, v_area, os.area_id))
      end
  ) then
    problems := problems || 'OVERLAP'::text;
  end if;

  select coalesce(sum(duration_min), 0) into v_week from public.visits
  where company_id = p_company and cleaner_id = p_cleaner and status = 'planned' and id is distinct from p_visit
    and on_date between v_monday and v_monday + 6;
  if v_week + p_duration > coalesce(wp.weekly_max_min, 2400) then problems := problems || 'WEEKLY_LIMIT'::text; end if;

  select coalesce(sum(duration_min), 0) into v_day from public.visits
  where company_id = p_company and cleaner_id = p_cleaner and status = 'planned' and id is distinct from p_visit and on_date = p_on_date;
  if v_day + p_duration > coalesce(wp.daily_max_min, 600) then problems := problems || 'DAILY_LIMIT'::text; end if;

  select least(min(starts_at), p_start), greatest(max(ends_at), p_end) into v_first, v_last from public.visits
  where company_id = p_company and cleaner_id = p_cleaner and status = 'planned' and id is distinct from p_visit and on_date = p_on_date;
  select max(ends_at) into v_prev_end from public.visits
  where company_id = p_company and cleaner_id = p_cleaner and status = 'planned' and id is distinct from p_visit and on_date = p_on_date - 1;
  select min(starts_at) into v_next_start from public.visits
  where company_id = p_company and cleaner_id = p_cleaner and status = 'planned' and id is distinct from p_visit and on_date = p_on_date + 1;
  if (v_prev_end is not null and v_first - v_prev_end < interval '11 hours')
     or (v_next_start is not null and v_next_start - v_last < interval '11 hours') then
    problems := problems || 'DAILY_REST'::text;
  end if;

  return problems;
end;
$$;

-- The visit trigger now also checks the rules whenever a person changes a
-- planned visit's cleaner, time, length or site (the system's own
-- rescheduling and generation are trusted: the board shows their problems).
create or replace function private.visit_before_write() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_tz text;
  v_system boolean := coalesce(current_setting('vuorokone.rescheduling', true), '') = 'on';
  v_problems text[];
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
  if new.cleaner_id is not null and new.status = 'planned' and not v_system
     and (tg_op = 'INSERT'
          or (new.cleaner_id, new.starts_at, new.duration_min, new.status, new.site_id)
             is distinct from (old.cleaner_id, old.starts_at, old.duration_min, old.status, old.site_id)) then
    v_problems := private.assignment_problems(new.company_id, new.id, new.site_id, new.cleaner_id, new.on_date,
                                              new.starts_at, new.ends_at, new.duration_min);
    if v_problems && array['SKILL', 'BLOCKED', 'EMPLOYMENT', 'ABSENT', 'OVERLAP'] then
      perform private.fail('rule_broken');
    end if;
    if cardinality(v_problems) > 0 and char_length(btrim(coalesce(new.override_reason, ''))) < 5 then
      perform private.fail('reason_required');
    end if;
  end if;
  if tg_op = 'UPDATE' then
    new.updated_at := now();
    if not v_system
       and (new.starts_at, new.duration_min, new.site_id) is distinct from (old.starts_at, old.duration_min, old.site_id) then
      new.detached := true;
    end if;
  end if;
  return new;
end;
$$;

-- Generation runs as the system and never gives a visit to someone who is away.
create or replace function private.generate_visits(p_company uuid, p_from date, p_to date) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_tz text;
  v_count integer;
  v_was text := coalesce(current_setting('vuorokone.rescheduling', true), '');
begin
  select time_zone into v_tz from public.companies where id = p_company;
  if v_tz is null then return 0; end if;
  perform set_config('vuorokone.rescheduling', 'on', true);

  insert into public.visits (company_id, site_id, agreement_id, occurrence_on, on_date, starts_at, duration_min, cleaner_id)
  select a.company_id, a.site_id, a.id, d::date, d::date,
         (d::date + make_interval(mins => a.start_min)) at time zone v_tz,
         a.duration_min,
         case when a.default_cleaner_id is not null and not private.is_away(p_company, a.default_cleaner_id, d::date)
              then a.default_cleaner_id end
  from public.agreements a
  join public.sites s on s.id = a.site_id and s.archived_at is null
  join public.customers c on c.id = s.customer_id and c.archived_at is null
  cross join lateral generate_series(greatest(p_from, a.starts_on), least(p_to, coalesce(a.ends_on, p_to)), interval '1 day') d
  where a.company_id = p_company
    and a.archived_at is null
    and private.occurs_on(a, d::date)
  on conflict (agreement_id, occurrence_on) where agreement_id is not null do nothing;

  get diagnostics v_count = row_count;
  perform set_config('vuorokone.rescheduling', v_was, true);
  return v_count;
end;
$$;

-- --------------------------------------------------------------------------
-- Actions
-- --------------------------------------------------------------------------

-- Someone is away from p_from to p_to (both included). A cleaner reports for
-- themself from today on; planners can report anyone. Their visits on those
-- days lose their cleaner, and the change reaches the cleaner's phone at once.
-- Returns how many visits now need someone else.
create function public.report_absence(p_company uuid, p_user uuid, p_from date, p_to date) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_count integer;
begin
  if not private.is_member(p_company) or (p_user is distinct from v_me and not private.can_plan(p_company)) then
    perform private.fail('not_allowed');
  end if;
  if not exists (select 1 from public.memberships where company_id = p_company and user_id = p_user) then
    perform private.fail('not_found');
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 60
     or (p_user = v_me and not private.can_plan(p_company) and p_from < private.today(p_company)) then
    perform private.fail('invalid_input');
  end if;

  insert into public.absences (company_id, user_id, starts_on, ends_on, reported_by)
  values (p_company, p_user, p_from, p_to, v_me);

  perform set_config('vuorokone.rescheduling', 'on', true);
  update public.visits
  set previous_cleaner_id = cleaner_id,
      cleaner_id = null,
      published_at = case when published_cleaner_id = p_user then now() else published_at end,
      published_cleaner_id = case when published_cleaner_id = p_user then null else published_cleaner_id end
  where company_id = p_company and cleaner_id = p_user and status = 'planned' and on_date between p_from and p_to;
  get diagnostics v_count = row_count;
  perform set_config('vuorokone.rescheduling', 'off', true);

  perform private.log(p_company, 'absence.reported', (select display_name from public.profiles where id = p_user),
                      jsonb_build_object('from', p_from, 'to', p_to, 'visits', v_count));
  return v_count;
end;
$$;

-- The person is back earlier than reported: the absence ends on p_last_day
-- (removed altogether if that is before it started). Visits already given to
-- others stay with them.
create function public.end_absence(p_absence uuid, p_last_day date) returns void
language plpgsql security definer set search_path = '' as $$
declare
  a public.absences;
begin
  select * into a from public.absences where id = p_absence;
  if not found or not private.can_plan(a.company_id) then perform private.fail('not_found'); end if;
  if p_last_day is null then perform private.fail('invalid_input'); end if;
  if p_last_day < a.starts_on then
    delete from public.absences where id = a.id;
  elsif p_last_day < a.ends_on then
    update public.absences set ends_on = p_last_day where id = a.id;
  end if;
  perform private.log(a.company_id, 'absence.ended', (select display_name from public.profiles where id = a.user_id));
end;
$$;

-- Publishes chosen visits now (same-day changes from the Today screen).
create function public.publish_visits(p_company uuid, p_ids uuid[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_count integer;
begin
  if not private.can_plan(p_company) then perform private.fail('not_allowed'); end if;
  update public.visits
  set published_at = now(),
      published_cleaner_id = cleaner_id,
      published_starts_at = starts_at,
      published_ends_at = ends_at,
      published_status = status
  where company_id = p_company and id = any (p_ids) and publish_pending;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function private.travel_min(uuid, uuid, uuid), private.is_away(uuid, uuid, date),
  private.assignment_problems(uuid, uuid, uuid, uuid, date, timestamptz, timestamptz, integer) from public;
revoke all on function public.report_absence(uuid, uuid, date, date), public.end_absence(uuid, date),
  public.publish_visits(uuid, uuid[]) from public, anon;
grant execute on function public.report_absence(uuid, uuid, date, date), public.end_absence(uuid, date),
  public.publish_visits(uuid, uuid[]) to authenticated;
