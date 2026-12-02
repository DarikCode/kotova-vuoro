-- Database tests for Phase 1 setup data (pgTAP). Run: npm run test:db
begin;
create extension if not exists pgtap with schema extensions;
select plan(34);

\set co '70000000-0000-4000-a000-000000000001'
\set other '70000000-0000-4000-a000-000000000002'
\set admin '70000000-0000-4000-b000-000000000001'
\set disp '70000000-0000-4000-b000-000000000002'
\set sup '70000000-0000-4000-b000-000000000003'
\set clean '70000000-0000-4000-b000-000000000004'
\set clean2 '70000000-0000-4000-b000-000000000005'
\set stranger '70000000-0000-4000-b000-000000000006'
\set kallio '70000000-0000-4000-c000-000000000001'
\set toolo '70000000-0000-4000-c000-000000000002'
\set farArea '70000000-0000-4000-c000-000000000003'
\set windows '70000000-0000-4000-d000-000000000001'
\set pets '70000000-0000-4000-d000-000000000002'
\set farSkill '70000000-0000-4000-d000-000000000003'
\set cust '70000000-0000-4000-e000-000000000001'
\set site '70000000-0000-4000-f000-000000000001'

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

insert into public.companies (id, name) values (:'co', 'Setup Test Oy'), (:'other', 'Far Away Oy');
select pg_temp.person(:'admin', 'admin@setup.example', :'co', '{admin}');
select pg_temp.person(:'disp', 'disp@setup.example', :'co', '{dispatcher}');
select pg_temp.person(:'sup', 'sup@setup.example', :'co', '{supervisor}');
select pg_temp.person(:'clean', 'clean@setup.example', :'co', '{cleaner}');
select pg_temp.person(:'clean2', 'clean2@setup.example', :'co', '{cleaner}');
select pg_temp.person(:'stranger', 'stranger@setup.example', :'other', '{owner}');
insert into public.areas (id, company_id, name) values (:'kallio', :'co', 'Kallio'), (:'toolo', :'co', 'Töölö'), (:'farArea', :'other', 'Far');
insert into public.skills (id, company_id, name) values (:'windows', :'co', 'Ikkunat'), (:'pets', :'co', 'Lemmikit'), (:'farSkill', :'other', 'Far skill');
insert into public.customers (id, company_id, name) values (:'cust', :'co', 'Perhe Testi');
insert into public.sites (id, company_id, customer_id, address, area_id) values (:'site', :'co', :'cust', 'Testikatu 1', :'kallio');
insert into public.site_access (site_id, company_id, instructions) values (:'site', :'co', 'Koodi 1234');

-- ------------------------------------------------------------------ integrity
select throws_ok(format($$insert into public.sites (company_id, customer_id, address, area_id) values (%L, %L, 'X', %L)$$, :'co', :'cust', :'farArea'),
  '23503', null, 'a site cannot point at another company''s area');
select throws_ok(format($$insert into public.site_skills (company_id, site_id, skill_id) values (%L, %L, %L)$$, :'co', :'site', :'farSkill'),
  '23503', null, 'a site cannot require another company''s skill');
select throws_ok(format($$insert into public.sites (company_id, customer_id, address) values (%L, %L, 'X')$$, :'other', :'cust'),
  '23503', null, 'a site cannot belong to another company''s customer');
select throws_ok(format($$insert into public.sites (company_id, customer_id, address, window_start_min, window_end_min) values (%L, %L, 'X', 600, 540)$$, :'co', :'cust'),
  '23514', null, 'a time window must end after it starts');
select is((select count(*) from public.activity_log where company_id = :'co' and kind in ('customer.created', 'site.created'))::int, 2,
  'new customers and sites are logged');

-- ------------------------------------------------------------------ cleaner
select pg_temp.login(:'clean');
set local role authenticated;
select is((select count(*) from public.areas)::int, 2, 'a cleaner sees their company''s areas only');
select is((select count(*) from public.skills)::int, 2, 'and its skills');
select is((select count(*) from public.customers)::int, 0, 'a cleaner cannot list customers');
select is((select count(*) from public.sites)::int, 0, 'or sites');
select is((select count(*) from public.site_access)::int, 0, 'or door codes');
select throws_ok(format($$insert into public.customers (company_id, name) values (%L, 'X')$$, :'co'),
  '42501', null, 'a cleaner cannot add customers');
select throws_ok(format($$select public.set_travel_time(%L, %L, %L, 10)$$, :'co', :'kallio', :'toolo'),
  'P0001', 'not_allowed', 'a cleaner cannot change travel times');
reset role;

-- ------------------------------------------------------------------ supervisor
select pg_temp.login(:'sup');
set local role authenticated;
select is((select count(*) from public.customers)::int, 1, 'a supervisor sees customers');
select is((select count(*) from public.site_access)::int, 0, 'but not door codes');
select throws_ok(format($$insert into public.customers (company_id, name) values (%L, 'X')$$, :'co'),
  '42501', null, 'a supervisor cannot add customers');
reset role;

-- ------------------------------------------------------------------ dispatcher
select pg_temp.login(:'disp');
set local role authenticated;
select lives_ok(format($$insert into public.customers (company_id, name, kind) values (%L, 'Toimisto Oy', 'business')$$, :'co'),
  'a dispatcher adds customers');
select lives_ok(format($$update public.sites set default_duration_min = 150 where id = %L$$, :'site'), 'and edits sites');
select is((select instructions from public.site_access where site_id = :'site'), 'Koodi 1234', 'and reads door codes');
select lives_ok(format($$insert into public.site_people (company_id, site_id, user_id, kind) values (%L, %L, %L, 'preferred')$$, :'co', :'site', :'clean'),
  'and marks a preferred cleaner');
select throws_ok(format($$delete from public.customers where id = %L$$, :'cust'), '42501', null,
  'customers are archived, never deleted');
select lives_ok(format($$update public.customers set archived_at = now() where id = %L$$, :'cust'), 'a customer can be archived');
select throws_ok(format($$insert into public.areas (company_id, name) values (%L, 'Pasila')$$, :'co'),
  '42501', null, 'only owners and admins add areas');
select throws_ok(format($$select public.set_worker_profile(%L, %L, null, '{}', 2400, null, 600, null, null, null, null)$$, :'co', :'clean'),
  'P0001', 'not_allowed', 'only owners and admins edit cleaner details');
reset role;
select is((select count(*) from public.activity_log where company_id = :'co' and kind = 'customer.archived')::int, 1, 'archiving is logged');

-- ------------------------------------------------------------------ admin
select pg_temp.login(:'admin');
set local role authenticated;
select lives_ok(format($$select public.set_travel_time(%L, %L, %L, 18)$$, :'co', :'kallio', :'toolo'), 'an admin sets a travel time');
select is((select count(*) from public.travel_times where minutes = 18)::int, 2, 'it is stored in both directions');
select throws_ok(format($$select public.set_travel_time(%L, %L, %L, 10)$$, :'co', :'kallio', :'farArea'),
  'P0001', 'not_found', 'travel times only between the company''s own areas');
select lives_ok(format($$select public.set_travel_time(%L, %L, %L, null)$$, :'co', :'toolo', :'kallio'), 'and clears it');
select is((select count(*) from public.travel_times)::int, 0, 'clearing removes both directions');
select lives_ok(format($$select public.set_worker_profile(%L, %L, %L, %L, 1500, 1200, 480, '2026-03-01', null, '+358 40 000 0001', null)$$,
  :'co', :'clean', :'kallio', array[:'windows', :'pets', :'pets']::uuid[]), 'an admin saves a cleaner''s details');
select is((select count(*) from public.worker_skills where user_id = :'clean')::int, 2, 'with each skill once');
select throws_ok(format($$select public.set_worker_profile(%L, %L, null, %L, 2400, null, 600, null, null, null, null)$$,
  :'co', :'clean', array[:'farSkill']::uuid[]), '23503', null, 'another company''s skill is refused');
reset role;

select pg_temp.login(:'clean2');
set local role authenticated;
select is((select count(*) from public.worker_profiles)::int, 0, 'a cleaner cannot see a colleague''s details');
reset role;
select pg_temp.login(:'clean');
set local role authenticated;
select is((select weekly_max_min from public.worker_profiles), 1500, 'but sees their own');
reset role;

select * from finish();
rollback;
