-- Database tests for assigning cleaners and publishing the week (pgTAP). Run: npm run test:db
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

\set co '72000000-0000-4000-a000-000000000001'
\set other '72000000-0000-4000-a000-000000000002'
\set disp '72000000-0000-4000-b000-000000000001'
\set sup '72000000-0000-4000-b000-000000000002'
\set clean '72000000-0000-4000-b000-000000000003'
\set clean2 '72000000-0000-4000-b000-000000000004'
\set stranger '72000000-0000-4000-b000-000000000005'
\set cust '72000000-0000-4000-e000-000000000001'
\set site '72000000-0000-4000-f000-000000000001'
\set daily '72000000-0000-4000-9000-000000000001'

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

insert into public.companies (id, name) values (:'co', 'Board Test Oy'), (:'other', 'Far Away Oy');
select pg_temp.person(:'disp', 'disp@board.example', :'co', '{dispatcher}');
select pg_temp.person(:'sup', 'sup@board.example', :'co', '{supervisor}');
select pg_temp.person(:'clean', 'clean@board.example', :'co', '{cleaner}');
select pg_temp.person(:'clean2', 'clean2@board.example', :'co', '{cleaner}');
select pg_temp.person(:'stranger', 'stranger@board.example', :'other', '{owner,cleaner}');
insert into public.customers (id, company_id, name) values (:'cust', :'co', 'Perhe Taulu');
insert into public.sites (id, company_id, customer_id, address) values (:'site', :'co', :'cust', 'Taulukatu 1');
insert into public.agreements (id, company_id, site_id, kind, weekdays, start_min, duration_min, starts_on)
values (:'daily', :'co', :'site', 'weekly', '{1,2,3,4,5,6,7}', 540, 120, private.today(:'co'));

-- Next week, Monday to Sunday: always in the future, whatever day the tests run.
select (date_trunc('week', private.today(:'co') + 7))::date as monday \gset
select private.generate_visits(:'co', :'monday'::date, :'monday'::date + 6);
select id as tue from public.visits where agreement_id = :'daily' and occurrence_on = :'monday'::date + 1 \gset

-- ------------------------------------------------------------------ assigning
select pg_temp.login(:'disp');
set local role authenticated;
select throws_ok(format($$update public.visits set cleaner_id = %L where id = %L$$, :'sup', :'tue'),
  'P0001', 'not_a_cleaner', 'only people with the cleaner role can be given visits');
update public.visits set cleaner_id = :'clean' where on_date between :'monday'::date and :'monday'::date + 2;
select ok(not (select detached from public.visits where id = :'tue'), 'choosing a cleaner is not a hand edit');
select is((select count(*) from public.visits where publish_pending)::int, 3, 'three assigned visits wait to be published');
select ok(not (select publish_pending from public.visits where on_date = :'monday'::date + 5), 'an unassigned, unpublished visit has nothing to publish');
reset role;

select pg_temp.login(:'sup');
set local role authenticated;
select throws_ok(format($$select public.publish_week(%L, %L)$$, :'co', :'monday'), 'P0001', 'not_allowed', 'a supervisor cannot publish');
reset role;

select pg_temp.login(:'disp');
set local role authenticated;
select throws_ok(format($$select public.publish_week(%L, %L)$$, :'co', (:'monday'::date + 1)), 'P0001', 'invalid_input', 'a week starts on Monday');
select is(public.publish_week(:'co', :'monday'), 3, 'a dispatcher publishes the week');
select is((select count(*) from public.visits where publish_pending)::int, 0, 'and nothing is left to publish');
select is(public.publish_week(:'co', :'monday'), 0, 'publishing again changes nothing');
reset role;
select is((select count(*) from public.activity_log where company_id = :'co' and kind = 'week.published')::int, 1, 'publishing is logged once');

-- ------------------------------------------------------------------ what cleaners see
select pg_temp.login(:'clean');
set local role authenticated;
select is((select count(*) from public.my_visits(:'co', :'monday'::date, :'monday'::date + 6))::int, 3, 'the cleaner sees their published visits');
select is((select customer_name || ' · ' || address from public.my_visits(:'co', :'monday'::date + 1, :'monday'::date + 1)),
  'Perhe Taulu · Taulukatu 1', 'with the customer and address');
reset role;

-- The planner hands Tuesday to someone else but has not published yet.
select pg_temp.login(:'disp');
set local role authenticated;
update public.visits set cleaner_id = :'clean2' where id = :'tue';
reset role;
select pg_temp.login(:'clean');
set local role authenticated;
select is((select count(*) from public.my_visits(:'co', :'monday'::date, :'monday'::date + 6))::int, 3, 'unpublished changes do not reach the phone');
reset role;
select pg_temp.login(:'clean2');
set local role authenticated;
select is((select count(*) from public.my_visits(:'co', :'monday'::date, :'monday'::date + 6))::int, 0, 'not even for the new cleaner');
reset role;

select pg_temp.login(:'disp');
set local role authenticated;
select is(public.publish_week(:'co', :'monday'), 1, 'publishing sends just the changed visit');
-- The agreement moves to 10:00: visits keep their cleaner and follow the new time.
update public.agreements set start_min = 600 where id = :'daily';
select ok(public.apply_agreement_changes(:'daily') > 0, 'the agreement change is applied');
select is((select cleaner_id from public.visits where id = :'tue'), :'clean2'::uuid, 'the visit keeps its cleaner');
select is((select (starts_at at time zone 'Europe/Helsinki')::time from public.visits where id = :'tue'), '10:00'::time, 'and moves to the new time');
select ok((select publish_pending and not detached from public.visits where id = :'tue'), 'which waits to be published again');
reset role;

select pg_temp.login(:'stranger');
set local role authenticated;
select is((select count(*) from public.my_visits(:'co', :'monday'::date, :'monday'::date + 6))::int, 0, 'another company sees nothing');
reset role;

select * from finish();
rollback;
