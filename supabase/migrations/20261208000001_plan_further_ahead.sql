-- Planning further ahead. The week plan can create visits up to twelve weeks
-- ahead (public.generate_visits already allowed that), and the company now
-- remembers how far it has planned:
--   * the nightly top-up keeps that far filled, not just four weeks, so a new
--     or changed agreement appears in every planned week;
--   * changing an agreement rebuilds as far ahead as was planned. Before this
--     it rebuilt only four weeks and silently dropped the agreement's visits
--     in weeks 5–12.

alter table public.companies add column planned_until date;

-- The last day the company has planned visits for: at least four weeks from
-- today, at most twelve.
create function private.plan_horizon(p_company uuid) returns date
language sql stable security definer set search_path = '' as $$
  select least(private.today(c.id) + 83, greatest(private.today(c.id) + 27, coalesce(c.planned_until, private.today(c.id) + 27)))
  from public.companies c where c.id = p_company;
$$;

-- Fills the next p_weeks weeks now (the planner's "Create visits" button).
create or replace function public.generate_visits(p_company uuid, p_weeks integer default 4) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_count integer;
  v_until date;
begin
  if not private.can_plan(p_company) then perform private.fail('not_allowed'); end if;
  if p_weeks < 1 or p_weeks > 12 then perform private.fail('invalid_input'); end if;
  v_until := private.today(p_company) + p_weeks * 7 - 1;
  update public.companies set planned_until = greatest(coalesce(planned_until, v_until), v_until) where id = p_company;
  v_count := private.generate_visits(p_company, private.today(p_company), v_until);
  if v_count > 0 then perform private.log(p_company, 'visits.generated', v_count::text); end if;
  return v_count;
end;
$$;

-- Nightly: keep every company's planned weeks filled (at least four).
create or replace function private.generate_all() returns void
language plpgsql security definer set search_path = '' as $$
declare
  c record;
begin
  for c in select id from public.companies loop
    perform private.generate_visits(c.id, private.today(c.id), private.plan_horizon(c.id));
  end loop;
end;
$$;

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

  perform private.generate_visits(a.company_id, v_today + 1, greatest(v_today + 28, private.plan_horizon(a.company_id)));
  return (select count(*) from public.visits where agreement_id = a.id and on_date > v_today and status = 'planned');
end;
$$;

revoke all on function private.plan_horizon(uuid), private.generate_all() from public, anon, authenticated;
revoke all on function public.generate_visits(uuid, integer), public.apply_agreement_changes(uuid) from public, anon;
grant execute on function public.generate_visits(uuid, integer), public.apply_agreement_changes(uuid) to authenticated;
