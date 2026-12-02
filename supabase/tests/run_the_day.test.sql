-- Database tests for the rule gate and absences (pgTAP). Run: npm run test:db
begin;
create extension if not exists pgtap with schema extensions;
select plan(29);

\set co '73000000-0000-4000-a000-000000000001'
\set other '73000000-0000-4000-a000-000000000002'
\set disp '73000000-0000-4000-b000-000000000001'
\set sup '73000000-0000-4000-b000-000000000002'
\set clean '73000000-0000-4000-b000-000000000003'
\set clean2 '73000000-0000-4000-b000-000000000004'
\set stranger '73000000-0000-4000-b000-000000000005'
\set a1 '73000000-0000-4000-c000-000000000001'
\set a2 '73000000-0000-4000-c000-000000000002'
\set a3 '73000000-0000-4000-c000-000000000003'
\set windows '73000000-0000-4000-d000-000000000001'
\set cust '73000000-0000-4000-e000-000000000001'
\set s1 '73000000-0000-4000-f000-000000000001'
\set s2 '73000000-0000-4000-f000-000000000002'
\set s3 '73000000-0000-4000-f000-000000000003'
\set fri '73000000-0000-4000-9000-000000000001'

create function pg_temp.person(uid uuid, mail text, company uuid, roles public.app_role[]) returns void language sql as $$
  insert into auth.users (instance_id, id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', mail, '{}', '{}', now(), now());
  insert into public.profiles (id, email, display_name) values (uid, mail, mail);
  insert into public.memberships (company_id, user_id, roles) values (company, uid, roles);
$$;
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
end;
$$;
-- An unassigned visit at a Helsinki time.
create function pg_temp.visit(site uuid, day date, clock time, minutes int) returns uuid language sql as $$
  insert into public.visits (company_id, site_id, starts_at, duration_min)
  values ('73000000-0000-4000-a000-000000000001', site, (day + clock) at time zone 'Europe/Helsinki', minutes)
  returning id;
$$;

insert into public.companies (id, name) values (:'co', 'Day Test Oy'), (:'other', 'Far Away Oy');
select pg_temp.person(:'disp', 'disp@day.example', :'co', '{dispatcher}');
select pg_temp.person(:'sup', 'sup@day.example', :'co', '{supervisor}');
select pg_temp.person(:'clean', 'clean@day.example', :'co', '{cleaner}');
select pg_temp.person(:'clean2', 'clean2@day.example', :'co', '{cleaner}');
select pg_temp.person(:'stranger', 'stranger@day.example', :'other', '{owner}');
insert into public.areas (id, company_id, name) values (:'a1', :'co', 'Kallio'), (:'a2', :'co', 'Töölö'), (:'a3', :'co', 'Pasila');
insert into public.travel_times (company_id, from_area, to_area, minutes) values (:'co', :'a1', :'a2', 30), (:'co', :'a2', :'a1', 30);
insert into public.skills (id, company_id, name) values (:'windows', :'co', 'Ikkunat');
insert into public.worker_profiles (company_id, user_id, weekly_max_min, daily_max_min) values (:'co', :'clean', 300, 240);
insert into public.worker_skills (company_id, user_id, skill_id) values (:'co', :'clean', :'windows');
insert into public.customers (id, company_id, name) values (:'cust', :'co', 'Perhe Päivä');
insert into public.sites (id, company_id, customer_id, address, area_id) values
  (:'s1', :'co', :'cust', 'Ikkunatie 1', :'a1'), (:'s2', :'co', :'cust', 'Toinen tie 2', :'a2'), (:'s3', :'co', :'cust', 'Kolmas tie 3', :'a3');
insert into public.site_skills (company_id, site_id, skill_id) values (:'co', :'s1', :'windows');
insert into public.site_people (company_id, site_id, user_id, kind) values (:'co', :'s3', :'clean', 'blocked');

-- 1 March 2027 is a Monday.
select pg_temp.visit(:'s1', '2027-03-01', '08:00', 120) as v1 \gset
select pg_temp.visit(:'s2', '2027-03-01', '10:15', 60) as v2 \gset
select pg_temp.visit(:'s2', '2027-03-01', '10:30', 60) as v3 \gset
select pg_temp.visit(:'s1', '2027-03-02', '08:00', 180) as v4 \gset
select pg_temp.visit(:'s3', '2027-03-03', '08:00', 60) as v5 \gset
select pg_temp.visit(:'s2', '2027-03-04', '19:00', 180) as v6 \gset
select pg_temp.visit(:'s2', '2027-03-05', '08:00', 60) as v7 \gset

-- ------------------------------------------------------------------ travel (same as src/lib/assign.ts)
select is(private.travel_min(:'co', null, null), 0, 'no travel between two unknown places');
select is(private.travel_min(:'co', null, :'a1'), 20, 'a default from an unknown place');
select is(private.travel_min(:'co', :'a1', :'a1'), 0, 'none within one area');
select is(private.travel_min(:'co', :'a2', :'a1'), 30, 'the entered time between areas');
select is(private.travel_min(:'co', :'a1', :'a3'), 20, 'a default when nobody has entered it');

-- ------------------------------------------------------------------ hard rules
select pg_temp.login(:'disp');
set local role authenticated;
select throws_ok(format($$update public.visits set cleaner_id = %L where id = %L$$, :'clean2', :'v1'), 'P0001', 'rule_broken', 'a missing skill is refused');
select throws_ok(format($$update public.visits set cleaner_id = %L where id = %L$$, :'clean', :'v5'), 'P0001', 'rule_broken', 'so is a blocked cleaner');
update public.visits set cleaner_id = :'clean' where id = :'v1';
select throws_ok(format($$update public.visits set cleaner_id = %L where id = %L$$, :'clean', :'v2'), 'P0001', 'rule_broken', 'and a clash once travel is counted');
select throws_ok(format($$update public.visits set cleaner_id = %L, override_reason = 'Kiire tänään' where id = %L$$, :'clean', :'v2'),
  'P0001', 'rule_broken', 'a reason does not bend a hard rule');
select lives_ok(format($$update public.visits set cleaner_id = %L where id = %L$$, :'clean', :'v3'), 'with enough time to travel it is fine');
select throws_ok(format($$update public.visits set starts_at = starts_at - interval '20 minutes' where id = %L$$, :'v3'),
  'P0001', 'rule_broken', 'moving an assigned visit is checked too');

-- ------------------------------------------------------------------ soft rules
select throws_ok(format($$update public.visits set cleaner_id = %L where id = %L$$, :'clean', :'v4'), 'P0001', 'reason_required', 'over the weekly limit needs a reason');
select lives_ok(format($$update public.visits set cleaner_id = %L, override_reason = 'Asiakas toivoi' where id = %L$$, :'clean', :'v4'), 'which is then accepted');
update public.visits set cleaner_id = :'clean2' where id = :'v6';
select throws_ok(format($$update public.visits set cleaner_id = %L where id = %L$$, :'clean2', :'v7'), 'P0001', 'reason_required', 'less than 11 hours of rest needs a reason');
select is(public.publish_week(:'co', '2027-03-01'), 4, 'the week is published');
reset role;

-- ------------------------------------------------------------------ absences
select pg_temp.login(:'clean');
set local role authenticated;
select throws_ok(format($$select public.report_absence(%L, %L, current_date - 1, current_date)$$, :'co', :'clean'),
  'P0001', 'invalid_input', 'a cleaner cannot report the past');
select throws_ok(format($$select public.report_absence(%L, %L, '2027-03-01', '2027-03-01')$$, :'co', :'clean2'),
  'P0001', 'not_allowed', 'or for a colleague');
select is(public.report_absence(:'co', :'clean', '2027-03-01', '2027-03-02'), 3, 'reporting sick frees up their visits');
select is((select count(*) from public.my_visits(:'co', '2027-03-01', '2027-03-07'))::int, 0, 'and they leave the phone at once');
reset role;
select ok((select bool_and(cleaner_id is null and previous_cleaner_id = :'clean' and not publish_pending) from public.visits where id in (:'v1', :'v3', :'v4')),
  'the visits remember who had them and need no extra publishing');
select is((select count(*) from public.activity_log where company_id = :'co' and kind = 'absence.reported')::int, 1, 'the report is logged');

select pg_temp.login(:'sup');
set local role authenticated;
select throws_ok(format($$select public.report_absence(%L, %L, '2027-03-03', '2027-03-03')$$, :'co', :'clean2'),
  'P0001', 'not_allowed', 'a supervisor cannot report others');
select is((select count(*) from public.absences)::int, 1, 'but sees every absence');
reset role;

select pg_temp.login(:'disp');
set local role authenticated;
select throws_ok(format($$update public.visits set cleaner_id = %L where id = %L$$, :'clean', :'v1'), 'P0001', 'rule_broken', 'someone who is away cannot be given visits');
select lives_ok(format($$select public.end_absence(id, '2027-03-01') from public.absences where user_id = %L$$, :'clean'), 'the office ends the absence early');
select lives_ok(format($$update public.visits set cleaner_id = %L, override_reason = 'Asiakas toivoi' where id = %L$$, :'clean', :'v4'), 'so Tuesday can be theirs again');
select is(public.publish_visits(:'co', array[:'v4']::uuid[]), 1, 'and published straight away');
-- Generation leaves out a default cleaner who is away.
select public.report_absence(:'co', :'clean2', '2027-03-12', '2027-03-12');
reset role;
insert into public.agreements (id, company_id, site_id, kind, weekdays, start_min, duration_min, starts_on, default_cleaner_id)
values (:'fri', :'co', :'s2', 'weekly', '{5}', 600, 60, '2027-03-08', :'clean2');
select private.generate_visits(:'co', '2027-03-08', '2027-03-21');
select is((select array_agg(cleaner_id is null order by on_date) from public.visits where agreement_id = :'fri'), '{t,f}'::boolean[],
  'generation skips a default cleaner who is away');

select pg_temp.login(:'clean2');
set local role authenticated;
select is((select count(*) from public.absences)::int, 1, 'a cleaner sees only their own absences');
reset role;

select * from finish();
rollback;
