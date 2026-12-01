-- Database tests for agreements and generated visits (pgTAP). Run: npm run test:db
begin;
create extension if not exists pgtap with schema extensions;
select plan(31);

\set co '71000000-0000-4000-a000-000000000001'
\set other '71000000-0000-4000-a000-000000000002'
\set disp '71000000-0000-4000-b000-000000000001'
\set sup '71000000-0000-4000-b000-000000000002'
\set clean '71000000-0000-4000-b000-000000000003'
\set clean2 '71000000-0000-4000-b000-000000000004'
\set stranger '71000000-0000-4000-b000-000000000005'
\set cust '71000000-0000-4000-e000-000000000001'
\set site '71000000-0000-4000-f000-000000000001'
\set oldSite '71000000-0000-4000-f000-000000000002'
\set daily '71000000-0000-4000-9000-000000000001'
\set sunday '71000000-0000-4000-9000-000000000002'
\set gone '71000000-0000-4000-9000-000000000003'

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
-- Dates on which a pattern falls, as private.occurs_on sees them.
create function pg_temp.dates(a public.agreements, from_d date, to_d date) returns date[] language sql as $$
  select coalesce(array_agg(d::date order by d), '{}') from generate_series(from_d, to_d, interval '1 day') d where private.occurs_on(a, d::date);
$$;
create function pg_temp.weekly(days int[], every int, starts date) returns public.agreements language sql as $$
  select row(null, null, null, 'weekly', every, days::smallint[], null, null, 480, 120, null, starts, null, null, null, now(), now())::public.agreements;
$$;
create function pg_temp.monthly(nth int, wd int, starts date) returns public.agreements language sql as $$
  select row(null, null, null, 'monthly', 1, '{}', nth, wd, 480, 120, null, starts, null, null, null, now(), now())::public.agreements;
$$;

insert into public.companies (id, name) values (:'co', 'Visit Test Oy'), (:'other', 'Far Away Oy');
select pg_temp.person(:'disp', 'disp@visits.example', :'co', '{dispatcher}');
select pg_temp.person(:'sup', 'sup@visits.example', :'co', '{supervisor}');
select pg_temp.person(:'clean', 'clean@visits.example', :'co', '{cleaner}');
select pg_temp.person(:'clean2', 'clean2@visits.example', :'co', '{cleaner}');
select pg_temp.person(:'stranger', 'stranger@visits.example', :'other', '{owner}');
insert into public.customers (id, company_id, name) values (:'cust', :'co', 'Perhe Testi');
insert into public.sites (id, company_id, customer_id, address) values (:'site', :'co', :'cust', 'Testikatu 1'), (:'oldSite', :'co', :'cust', 'Vanhatie 2');

-- ------------------------------------------------------------------ the rule (same dates as tests/unit/recurrence.test.ts)
select is(pg_temp.dates(pg_temp.weekly('{2}', 1, '2026-12-01'), '2026-12-01', '2026-12-31'),
  '{2026-12-01,2026-12-08,2026-12-15,2026-12-22,2026-12-29}'::date[], 'every Tuesday');
select is(pg_temp.dates(pg_temp.weekly('{1,4}', 1, '2026-12-01'), '2026-12-01', '2026-12-10'),
  '{2026-12-03,2026-12-07,2026-12-10}'::date[], 'several weekdays');
select is(pg_temp.dates(pg_temp.weekly('{1}', 2, '2026-12-03'), '2026-11-30', '2027-01-15'),
  '{2026-12-14,2026-12-28,2027-01-11}'::date[], 'every other week, counted from the start date''s week');
select is(pg_temp.dates(pg_temp.weekly('{5}', 4, '2026-12-04'), '2026-12-01', '2027-02-28'),
  '{2026-12-04,2027-01-01,2027-01-29,2027-02-26}'::date[], 'every fourth week across the new year');
select is(pg_temp.dates(pg_temp.monthly(1, 1, '2026-12-01'), '2026-12-01', '2027-03-31'),
  '{2026-12-07,2027-01-04,2027-02-01,2027-03-01}'::date[], 'the first Monday of each month');
select is(pg_temp.dates(pg_temp.monthly(-1, 5, '2026-12-01'), '2026-12-01', '2027-03-31'),
  '{2026-12-25,2027-01-29,2027-02-26,2027-03-26}'::date[], 'the last Friday of each month');
select is(pg_temp.dates(pg_temp.monthly(4, 3, '2026-12-01'), '2026-12-01', '2027-01-31'),
  '{2026-12-23,2027-01-27}'::date[], 'the fourth Wednesday');

-- ------------------------------------------------------------------ integrity
select throws_ok(format($$insert into public.agreements (company_id, site_id, kind, weekdays, start_min, duration_min, starts_on) values (%L, %L, 'weekly', '{}', 480, 120, '2027-01-01')$$, :'co', :'site'),
  '23514', null, 'a weekly agreement needs at least one weekday');
select throws_ok(format($$insert into public.agreements (company_id, site_id, kind, weekdays, start_min, duration_min, starts_on, ends_on) values (%L, %L, 'weekly', '{1}', 480, 120, '2027-01-10', '2027-01-01')$$, :'co', :'site'),
  '23514', null, 'and cannot end before it starts');
select throws_ok(format($$insert into public.agreements (company_id, site_id, kind, weekdays, start_min, duration_min, starts_on, default_cleaner_id) values (%L, %L, 'weekly', '{1}', 480, 120, '2027-01-01', %L)$$, :'co', :'site', :'stranger'),
  '23503', null, 'the default cleaner must belong to the company');
select is((select count(*) from cron.job where jobname = 'vuorokone-generate-visits')::int, 1, 'visits are topped up every night');

-- ------------------------------------------------------------------ generation
-- Every Sunday 08:00 around the 2027 spring clock change (28 March in Finland).
insert into public.agreements (id, company_id, site_id, kind, weekdays, start_min, duration_min, starts_on, default_cleaner_id)
values (:'sunday', :'co', :'site', 'weekly', '{7}', 480, 150, '2027-03-01', :'clean');
select is(private.generate_visits(:'co', '2027-03-15', '2027-04-11'), 4, 'generation creates one visit per date');
select is(private.generate_visits(:'co', '2027-03-15', '2027-04-11'), 0, 'and running it again creates nothing');
select is((select array_agg(distinct (starts_at at time zone 'Europe/Helsinki')::time) from public.visits where agreement_id = :'sunday'),
  '{08:00:00}'::time[], 'every visit starts at 08:00 local time, before and after the clock change');
select is((select array_agg(extract(hour from starts_at at time zone 'UTC')::int order by starts_at) from public.visits where agreement_id = :'sunday'),
  '{6,5,5,5}'::int[], 'which is a different UTC hour once summer time begins');
select ok((select bool_and(ends_at = starts_at + interval '150 minutes' and cleaner_id = :'clean') from public.visits where agreement_id = :'sunday'),
  'visits get the agreement''s length and default cleaner');

insert into public.agreements (id, company_id, site_id, kind, weekdays, start_min, duration_min, starts_on)
values (:'gone', :'co', :'oldSite', 'weekly', '{1,2,3,4,5,6,7}', 600, 60, '2027-03-01');
update public.sites set archived_at = now() where id = :'oldSite';
select is(private.generate_visits(:'co', '2027-03-15', '2027-03-21'), 0, 'an archived site gets no visits');

-- Daily from today: exercises the planner's actions, which work from today on.
insert into public.agreements (id, company_id, site_id, kind, weekdays, start_min, duration_min, starts_on)
values (:'daily', :'co', :'site', 'weekly', '{1,2,3,4,5,6,7}', 540, 60, private.today(:'co'));
select private.today(:'co') as today \gset

-- ------------------------------------------------------------------ who may do what
select pg_temp.login(:'clean');
set local role authenticated;
select throws_ok(format($$select public.generate_visits(%L)$$, :'co'), 'P0001', 'not_allowed', 'a cleaner cannot create visits');
select is((select count(*) from public.agreements)::int, 0, 'or read agreements');
reset role;

select pg_temp.login(:'disp');
set local role authenticated;
select is(public.generate_visits(:'co', 2), 14, 'a dispatcher fills the next two weeks');
select throws_ok(format($$select public.generate_visits(%L, 13)$$, :'co'), 'P0001', 'invalid_input', 'at most twelve weeks at a time');
-- Move tomorrow's visit two hours later; it must survive a pattern change.
update public.visits set starts_at = starts_at + interval '2 hours'
where agreement_id = :'daily' and on_date = :'today'::date + 1;
select ok((select detached from public.visits where agreement_id = :'daily' and on_date = :'today'::date + 1), 'a hand-edited visit is marked');
select throws_ok(format($$update public.visits set published_at = now() where agreement_id = %L$$, :'daily'),
  '42501', null, 'publishing is not a plain edit');
update public.agreements set start_min = 600 where id = :'daily';
select is(public.apply_agreement_changes(:'daily'), 28, 'a changed agreement rebuilds the next four weeks');
select is((select count(*) from public.visits where agreement_id = :'daily' and on_date > :'today'::date and (starts_at at time zone 'Europe/Helsinki')::time = '10:00')::int,
  27, 'at the new time, keeping the moved visit as it was');
reset role;

select is((select count(*) from public.activity_log where company_id = :'co' and kind = 'visits.generated')::int, 1, 'creating visits is logged');
update public.visits set published_at = now(), published_cleaner_id = cleaner_id, published_starts_at = starts_at, published_ends_at = ends_at, published_status = status
where agreement_id = :'sunday' and occurrence_on = '2027-03-21';

select pg_temp.login(:'sup');
set local role authenticated;
select ok((select count(*) from public.visits)::int > 0, 'the office sees every visit');
select throws_ok(format($$insert into public.agreements (company_id, site_id, kind, weekdays, start_min, duration_min, starts_on) values (%L, %L, 'weekly', '{1}', 480, 120, '2027-01-01')$$, :'co', :'site'),
  '42501', null, 'a supervisor cannot add agreements');
reset role;

select pg_temp.login(:'clean');
set local role authenticated;
select is((select count(*) from public.visits)::int, 0, 'a cleaner cannot read the visits table');
select is((select count(*) from public.my_visits(:'co', '2027-03-01', '2027-04-30'))::int, 1, 'but sees their own published visits');
reset role;

select pg_temp.login(:'stranger');
set local role authenticated;
select is((select count(*) from public.visits)::int, 0, 'another company sees nothing');
reset role;

select * from finish();
rollback;
