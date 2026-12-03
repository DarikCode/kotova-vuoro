-- Database tests for customer notices and corrected hours (pgTAP). Run: npm run test:db
begin;
create extension if not exists pgtap with schema extensions;
select plan(26);

\set co '79000000-0000-4000-a000-000000000001'
\set disp '79000000-0000-4000-b000-000000000001'
\set sup '79000000-0000-4000-b000-000000000002'
\set clean '79000000-0000-4000-b000-000000000003'
\set clean2 '79000000-0000-4000-b000-000000000004'
\set cust '79000000-0000-4000-e000-000000000001'
\set site '79000000-0000-4000-f000-000000000001'
\set daily '79000000-0000-4000-9000-000000000001'

create function pg_temp.person(uid uuid, mail text, name text, company uuid, roles public.app_role[]) returns void language sql as $$
  insert into auth.users (instance_id, id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', mail, '{}', '{}', now(), now());
  insert into public.profiles (id, email, display_name) values (uid, mail, name);
  insert into public.memberships (company_id, user_id, roles) values (company, uid, roles);
$$;
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
end;
$$;

insert into public.companies (id, name) values (:'co', 'Notice Test Oy');
select pg_temp.person(:'disp', 'disp@notice.example', 'Dina Dispa', :'co', '{dispatcher}');
select pg_temp.person(:'sup', 'sup@notice.example', 'Sulo Super', :'co', '{supervisor}');
select pg_temp.person(:'clean', 'clean@notice.example', 'Iida Siivooja', :'co', '{cleaner}');
select pg_temp.person(:'clean2', 'clean2@notice.example', 'Aino Maria Pesu', :'co', '{cleaner}');
insert into public.customers (id, company_id, name, phone) values (:'cust', :'co', 'Perhe Viesti', '+358401234567');
insert into public.sites (id, company_id, customer_id, address) values (:'site', :'co', :'cust', 'Viestikatu 1');
insert into public.agreements (id, company_id, site_id, kind, weekdays, start_min, duration_min, starts_on)
values (:'daily', :'co', :'site', 'weekly', '{1,2,3,4,5,6,7}', 540, 120, private.today(:'co'));

-- Next week: always in the future, whatever day the tests run.
select (date_trunc('week', private.today(:'co') + 7))::date as monday \gset
select private.generate_visits(:'co', :'monday'::date, :'monday'::date + 6);
select id as mon from public.visits where agreement_id = :'daily' and occurrence_on = :'monday'::date \gset
select id as tue from public.visits where agreement_id = :'daily' and occurrence_on = :'monday'::date + 1 \gset
select id as wed from public.visits where agreement_id = :'daily' and occurrence_on = :'monday'::date + 2 \gset
select id as thu from public.visits where agreement_id = :'daily' and occurrence_on = :'monday'::date + 3 \gset

-- ------------------------------------------------------------------ notices
select pg_temp.login(:'disp');
set local role authenticated;
update public.visits set cleaner_id = :'clean' where id in (:'mon', :'tue', :'wed', :'thu');
select public.publish_week(:'co', :'monday');
select is((select count(*) from public.customer_notices)::int, 0, 'the first publication is the normal schedule: no notice');

update public.visits set starts_at = starts_at + interval '2 hours' where id = :'tue';
select public.publish_week(:'co', :'monday');
select is((select kind from public.customer_notices where visit_id = :'tue' and status = 'open'), 'moved', 'a published move drafts a notice');
select is((select (new_starts_at - old_starts_at) from public.customer_notices where visit_id = :'tue'), interval '2 hours',
  'with the old and the new time');
select is((select address from public.customer_notices where visit_id = :'tue'), 'Viestikatu 1', 'and the address');

update public.visits set starts_at = starts_at + interval '1 hour' where id = :'tue';
select public.publish_week(:'co', :'monday');
select is((select count(*) from public.customer_notices where visit_id = :'tue')::int, 1, 'moving it again updates the same notice');
select is((select (new_starts_at - old_starts_at) from public.customer_notices where visit_id = :'tue'), interval '3 hours',
  'still compared with what the customer was told first');

update public.visits set starts_at = starts_at - interval '3 hours' where id = :'tue';
select public.publish_week(:'co', :'monday');
select is((select count(*) from public.customer_notices where visit_id = :'tue')::int, 0, 'moving it back removes the notice');

update public.visits set status = 'cancelled' where id = :'wed';
select public.publish_week(:'co', :'monday');
select is((select kind from public.customer_notices where visit_id = :'wed'), 'cancelled', 'a published cancellation drafts a notice');

update public.visits set cleaner_id = :'clean2' where id = :'mon';
select public.publish_week(:'co', :'monday');
select is((select kind || ' ' || new_cleaner_name from public.customer_notices where visit_id = :'mon'), 'cleaner_changed Aino',
  'a home customer hears about a new cleaner, by first name only');
update public.visits set cleaner_id = :'clean' where id = :'mon';
select public.publish_week(:'co', :'monday');
select is((select count(*) from public.customer_notices where visit_id = :'mon')::int, 0, 'and nothing once the first cleaner is back');
reset role;

update public.customers set notice_channel = 'none' where id = :'cust';
select pg_temp.login(:'disp');
set local role authenticated;
update public.visits set starts_at = starts_at + interval '1 hour' where id = :'thu';
select public.publish_week(:'co', :'monday');
select is((select count(*) from public.customer_notices where visit_id = :'thu')::int, 0, 'a customer who wants no notices gets none');
reset role;
update public.customers set notice_channel = 'sms' where id = :'cust';

select id as notice from public.customer_notices where visit_id = :'wed' \gset

select pg_temp.login(:'clean');
set local role authenticated;
select is((select count(*) from public.customer_notices)::int, 0, 'cleaners do not see customer notices');
select throws_ok(format($$select public.handle_notice(%L, 'sent')$$, :'notice'), 'P0001', 'not_found', 'or handle them');
reset role;

select pg_temp.login(:'sup');
set local role authenticated;
select is((select count(*) from public.customer_notices)::int, 1, 'a supervisor sees them');
select throws_ok(format($$select public.handle_notice(%L, 'sent')$$, :'notice'), 'P0001', 'not_found', 'but planners handle them');
reset role;

select pg_temp.login(:'disp');
set local role authenticated;
select throws_ok(format($$select public.handle_notice(%L, 'lost')$$, :'notice'), 'P0001', 'invalid_input', 'only known outcomes');
select lives_ok(format($$select public.handle_notice(%L, 'sent', 'Hei! Keskiviikon siivous on peruttu.')$$, :'notice'), 'a dispatcher marks it sent');
select is((select status || ' ' || body from public.customer_notices where id = :'notice'), 'sent Hei! Keskiviikon siivous on peruttu.',
  'keeping the text that was sent');
select is((select handled_by from public.customer_notices where id = :'notice'), :'disp'::uuid, 'and who sent it');
select lives_ok(format($$select public.handle_notice(%L, 'open')$$, :'notice'), 'a mistake can be undone');
select ok((select handled_at is null from public.customer_notices where id = :'notice'), 'reopened');
reset role;

-- ------------------------------------------------------------------ corrected hours
-- Yesterday's visit, checked in but never checked out.
select set_config('vuorokone.rescheduling', 'on', true);
insert into public.visits (company_id, site_id, starts_at, duration_min, cleaner_id, checked_in_at)
values (:'co', :'site', (private.today(:'co') - 1 + time '09:00') at time zone 'Europe/Helsinki', 120, :'clean',
        (private.today(:'co') - 1 + time '09:05') at time zone 'Europe/Helsinki')
returning id as past \gset
select set_config('vuorokone.rescheduling', 'off', true);
select (private.today(:'co') - 1 + time '09:00') at time zone 'Europe/Helsinki' as t9 \gset

select pg_temp.login(:'disp');
set local role authenticated;
select throws_ok(format($$select public.fix_visit_times(%L, %L, %L, 'Unohti lopettaa')$$, :'past', :'t9', (:'t9'::timestamptz + interval '2 hours')),
  'P0001', 'not_allowed', 'a dispatcher cannot correct hours');
reset role;

select pg_temp.login(:'sup');
set local role authenticated;
select throws_ok(format($$select public.fix_visit_times(%L, %L, %L, 'x')$$, :'past', :'t9', (:'t9'::timestamptz + interval '2 hours')),
  'P0001', 'reason_required', 'a correction needs a reason');
select throws_ok(format($$select public.fix_visit_times(%L, %L, %L, 'Unohti lopettaa')$$, :'past', :'t9', (:'t9'::timestamptz - interval '1 hour')),
  'P0001', 'invalid_input', 'and must end after it starts');
select public.fix_visit_times(:'past', :'t9', :'t9'::timestamptz + interval '2 hours 10 minutes', 'Unohti lopettaa');
select is((select (checked_out_at - checked_in_at) || ' ' || times_fixed_reason from public.visits where id = :'past'),
  '02:10:00 Unohti lopettaa', 'a supervisor corrects the times, with the reason kept');
reset role;
select is((select count(*) from public.activity_log where company_id = :'co' and kind = 'visit.times_fixed')::int, 1, 'and it is logged');

select * from finish();
rollback;
