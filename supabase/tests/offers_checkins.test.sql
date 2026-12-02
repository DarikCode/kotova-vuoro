-- Database tests for offers and check-in/out (pgTAP). Run: npm run test:db
begin;
create extension if not exists pgtap with schema extensions;
select plan(30);

\set co '74000000-0000-4000-a000-000000000001'
\set other '74000000-0000-4000-a000-000000000002'
\set disp '74000000-0000-4000-b000-000000000001'
\set clean '74000000-0000-4000-b000-000000000002'
\set clean2 '74000000-0000-4000-b000-000000000003'
\set clean3 '74000000-0000-4000-b000-000000000004'
\set clean4 '74000000-0000-4000-b000-000000000005'
\set stranger '74000000-0000-4000-b000-000000000006'
\set cust '74000000-0000-4000-e000-000000000001'
\set site '74000000-0000-4000-f000-000000000001'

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
create function pg_temp.visit(day date, clock time, minutes int, cleaner uuid default null) returns uuid language sql as $$
  insert into public.visits (company_id, site_id, starts_at, duration_min, cleaner_id)
  values ('74000000-0000-4000-a000-000000000001', '74000000-0000-4000-f000-000000000001', (day + clock) at time zone 'Europe/Helsinki', minutes, cleaner)
  returning id;
$$;
create function pg_temp.offer_status(visit uuid, cleaner uuid) returns text language sql as $$
  select status from public.offers where visit_id = visit and cleaner_id = cleaner order by sent_at desc limit 1;
$$;

insert into public.companies (id, name) values (:'co', 'Offer Test Oy'), (:'other', 'Far Away Oy');
select pg_temp.person(:'disp', 'disp@offer.example', :'co', '{dispatcher}');
select pg_temp.person(:'clean', 'clean@offer.example', :'co', '{cleaner}');
select pg_temp.person(:'clean2', 'clean2@offer.example', :'co', '{cleaner}');
select pg_temp.person(:'clean3', 'clean3@offer.example', :'co', '{cleaner}');
select pg_temp.person(:'clean4', 'clean4@offer.example', :'co', '{cleaner}');
select pg_temp.person(:'stranger', 'stranger@offer.example', :'other', '{owner,cleaner}');
insert into public.customers (id, company_id, name) values (:'cust', :'co', 'Perhe Tarjous');
insert into public.sites (id, company_id, customer_id, address) values (:'site', :'co', :'cust', 'Tarjoustie 1');
insert into public.site_people (company_id, site_id, user_id, kind) values (:'co', :'site', :'clean3', 'blocked');

select private.today(:'co') as today \gset
select pg_temp.visit(:'today'::date + 1, '10:00', 60) as vt \gset
select pg_temp.visit(:'today'::date + 1, '14:00', 60) as vt2 \gset
select pg_temp.visit(:'today'::date + 1, '16:00', 60) as vt3 \gset
select pg_temp.visit(:'today'::date + 1, '18:00', 60) as vt5 \gset
select pg_temp.visit(:'today'::date + 1, '18:30', 30) as vt6 \gset
select pg_temp.visit(:'today'::date + 2, '10:00', 60) as vt4 \gset
select pg_temp.visit(:'today'::date, '00:15', 60, :'clean') as vtoday \gset
update public.visits set published_at = now(), published_cleaner_id = cleaner_id, published_starts_at = starts_at,
  published_ends_at = ends_at, published_status = status where id = :'vtoday';

-- ------------------------------------------------------------------ sending
select pg_temp.login(:'clean');
set local role authenticated;
select throws_ok(format($$select public.offer_visit(%L, array[%L]::uuid[])$$, :'vt', :'clean2'), 'P0001', 'not_found', 'a cleaner cannot send offers');
reset role;

select pg_temp.login(:'disp');
set local role authenticated;
select throws_ok(format($$select public.offer_visit(%L, array[%L, %L, %L, %L]::uuid[])$$, :'vt', :'clean', :'clean2', :'clean3', :'clean4'),
  'P0001', 'invalid_input', 'at most three people at a time');
select throws_ok(format($$select public.offer_visit(%L, array[%L]::uuid[])$$, :'vt', :'clean3'), 'P0001', 'rule_broken', 'only people who fit');
select throws_ok(format($$select public.offer_visit(%L, array[%L]::uuid[])$$, :'vtoday', :'clean2'), 'P0001', 'offer_closed', 'only visits nobody has');
select is(public.offer_visit(:'vt', array[:'clean', :'clean2', :'clean4']::uuid[]), 3, 'a dispatcher offers a visit to three people');
select is(public.offer_visit(:'vt', array[:'clean']::uuid[]), 0, 'offering again to the same person adds nothing');
reset role;
select is((select count(*) from public.activity_log where company_id = :'co' and kind = 'visit.offered')::int, 2, 'offers are logged');

-- ------------------------------------------------------------------ answering
select pg_temp.login(:'clean2');
set local role authenticated;
select is((select count(*) from public.my_offers(:'co'))::int, 1, 'the cleaner sees the offer');
select is((select customer_name || ' · ' || address from public.my_offers(:'co')), 'Perhe Tarjous · Tarjoustie 1', 'with the customer and address');
select lives_ok(format($$select public.decline_offer(id) from public.offers where visit_id = %L$$, :'vt'), 'and can say no');
select is((select count(*) from public.my_offers(:'co'))::int, 0, 'which takes it off their phone');
select throws_ok(format($$select public.decline_offer(id) from public.offers where visit_id = %L$$, :'vt'), 'P0001', 'offer_closed', 'an answer is final');
reset role;

select pg_temp.login(:'stranger');
set local role authenticated;
select is((select count(*) from public.offers)::int, 0, 'other companies see no offers');
reset role;

select pg_temp.login(:'clean');
set local role authenticated;
select is((select public.accept_offer(id) from public.offers where visit_id = :'vt'), 'accepted', 'the first to accept gets the visit');
select is((select count(*) from public.my_visits(:'co', :'today'::date + 1, :'today'::date + 1))::int, 1, 'and has it on the phone at once');
reset role;
select ok((select cleaner_id = :'clean' and published_cleaner_id = :'clean' and not publish_pending from public.visits where id = :'vt'),
  'the visit is theirs and published');

select pg_temp.login(:'clean4');
set local role authenticated;
select is((select public.accept_offer(id) from public.offers where visit_id = :'vt'), 'taken', 'the next one is told someone was quicker');
reset role;

select pg_temp.login(:'disp');
set local role authenticated;
select is((select array_agg(status order by status) from public.offers where visit_id = :'vt'), '{accepted,declined,filled}'::text[],
  'the office sees how everyone answered');

-- Expired offers cannot be accepted.
select is(public.offer_visit(:'vt2', array[:'clean4']::uuid[], 5), 1, 'a short offer');
reset role;
update public.offers set sent_at = now() - interval '10 minutes', expires_at = now() - interval '5 minutes' where visit_id = :'vt2';
select pg_temp.login(:'clean4');
set local role authenticated;
select is((select count(*) from public.my_offers(:'co'))::int, 0, 'an expired offer leaves the phone');
select is((select public.accept_offer(id) from public.offers where visit_id = :'vt2'), 'expired', 'and cannot be accepted');
reset role;

-- Giving the visit away in the office closes the offers; so does withdrawing them.
select pg_temp.login(:'disp');
set local role authenticated;
select public.offer_visit(:'vt3', array[:'clean2']::uuid[]);
update public.visits set cleaner_id = :'clean4' where id = :'vt3';
select is(pg_temp.offer_status(:'vt3', :'clean2'), 'filled', 'assigning in the office closes open offers');
select public.offer_visit(:'vt4', array[:'clean2']::uuid[]);
select is(public.withdraw_offers(:'vt4'), 1, 'the office can withdraw offers');
-- A visit that no longer fits when accepted: someone gave them a clashing visit meanwhile.
select public.offer_visit(:'vt5', array[:'clean']::uuid[]);
update public.visits set cleaner_id = :'clean' where id = :'vt6';
reset role;
select pg_temp.login(:'clean');
set local role authenticated;
select is((select public.accept_offer(id) from public.offers where visit_id = :'vt5'), 'unfit', 'the rules are checked again on accepting');

-- ------------------------------------------------------------------ check-in and out
select throws_ok(format($$select public.check_out(%L)$$, :'vtoday'), 'P0001', 'not_checked_in', 'finishing needs a start');
select ok(public.check_in(:'vtoday') is not null, 'the cleaner checks in');
select ok((select checked_in_at is not null and checked_out_at is null from public.my_visits(:'co', :'today', :'today')), 'the phone shows the visit started');
select ok(public.check_out(:'vtoday') is not null, 'and checks out');
select throws_ok(format($$select public.check_in(%L)$$, :'vt'), 'P0001', 'not_today', 'only today''s visits');
reset role;
select pg_temp.login(:'clean2');
set local role authenticated;
select throws_ok(format($$select public.check_in(%L)$$, :'vtoday'), 'P0001', 'not_found', 'and only one''s own');
reset role;

select * from finish();
rollback;
