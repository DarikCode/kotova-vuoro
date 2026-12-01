-- Database tests for step 10: offers ("Tarjoa 3 parhaalle") and supervisor decisions.
-- Run: npm run test:db  (needs the local stack: npx supabase start)
begin;
create extension if not exists pgtap with schema extensions;
select plan(48);

\set dispatcher '00000000-0000-4000-a000-000000000001'
\set supervisor '00000000-0000-4000-a000-000000000002'
\set aino '00000000-0000-4000-a000-000000000003'
\set mikko '00000000-0000-4000-a000-000000000004'

create function pg_temp.login(uid text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
end;
$$;

select private.reset_to_seed();

-- ---------------------------------------------------------------- dispatcher sends offers
select pg_temp.login(:'dispatcher');
set local role authenticated;
select lives_ok($$select public.report_sick('c-aino')$$, 'setup: Aino is sick');
select lives_ok($$select public.create_offers('v-01', array['c-mikko', 'c-elina', 'c-ville'], array['Hei Mikko', 'Hei Elina', 'Hei Ville'])$$,
  'the dispatcher offers v-01 to the top 3');
select is((select count(*) from public.offers where visit_id = 'v-01' and status = 'open')::int, 3, 'three open offers');
select ok((select bool_and(expires_at between now() + interval '14 minutes' and now() + interval '16 minutes') from public.offers),
  'offers expire in 15 minutes');
select is((select status from public.visits where id = 'v-01'), 'uncovered', 'the visit stays uncovered while they decide');
select is((select count(*) from public.outbox where kind = 'sms' and body like 'Hei %')::int, 3, 'one SMS draft per cleaner');
select throws_ok($$select public.create_offers('v-01', array['c-sanna'], array['x'])$$, 'P0001', 'OFFERS_OPEN',
  'no second round while the first is open');
select throws_ok($$select public.create_offers('v-03', array['c-leena'], array['x'])$$, 'P0001', 'RULE_BLOCKED',
  'only cleaners who pass every rule can be offered a visit');
select throws_ok($$select public.create_offers('v-03', '{}', '{}')$$, 'P0001', 'BAD_REQUEST', 'offering to nobody is refused');
select throws_ok($$select public.create_offers('v-03', array['c-mikko','c-elina','c-ville','c-sanna'], array['a','b','c','d'])$$,
  'P0001', 'BAD_REQUEST', 'at most three cleaners per round');
reset role;

-- ---------------------------------------------------------------- what cleaners see
select pg_temp.login(:'mikko');
set local role authenticated;
select is((select count(*) from public.offers)::int, 1, 'Mikko sees only his own offer');
select is((select count(*) from public.visits)::int, 3, 'Mikko sees his 2 visits plus the one offered to him');
select is((select count(*) from public.customers where id = 'k-01')::int, 1, 'and the customer of the offered visit');
select is((select count(*) from public.customer_contacts)::int, 0, 'but still no customer phone numbers');
select throws_ok($$select public.create_offers('v-02', array['c-jari'], array['x'])$$, 'P0001', 'FORBIDDEN', 'a cleaner cannot send offers');
reset role;

select pg_temp.login(:'aino');
set local role authenticated;
select is((select count(*) from public.offers)::int, 0, 'Aino sees nobody else''s offers');
select throws_ok($$select public.accept_offer((select min(id) from public.offers))$$, 'P0001', 'NOT_FOUND',
  'a cleaner cannot accept someone else''s offer');
reset role;

-- ---------------------------------------------------------------- Mikko accepts: first one wins
select pg_temp.login(:'mikko');
set local role authenticated;
select lives_ok($$select public.accept_offer((select id from public.offers where cleaner_id = 'c-mikko'))$$, 'Mikko takes the visit');
select throws_ok($$select public.accept_offer((select id from public.offers where cleaner_id = 'c-mikko'))$$, 'P0001', 'ALREADY_FILLED',
  'tapping again just says it is filled');
reset role;

select is((select cleaner_id || ' ' || status from public.visits where id = 'v-01'), 'c-mikko covered', 'v-01 is Mikko''s now');
select is((select string_agg(status, ',' order by id) from public.offers where visit_id = 'v-01'), 'accepted,filled,filled',
  'the others'' offers are marked filled');
select throws_ok($$update public.offers set status = 'accepted' where cleaner_id = 'c-elina'$$, '23505', null,
  'the database allows only one accepted offer per visit, even bypassing the functions');

-- ---------------------------------------------------------------- a direct assignment fills open offers
select pg_temp.login(:'dispatcher');
set local role authenticated;
select lives_ok($$select public.create_offers('v-04', array['c-mikko', 'c-elina'], array['a', 'b'])$$, 'v-04 offered to Mikko and Elina');
select lives_ok($$select public.assign_visit('v-04', 'c-elina', 'Hei Elina')$$, 'the dispatcher gives v-04 to Elina directly');
reset role;
select pg_temp.login(:'mikko');
set local role authenticated;
select throws_ok($$select public.accept_offer((select id from public.offers where cleaner_id = 'c-mikko' and visit_id = 'v-04'))$$,
  'P0001', 'ALREADY_FILLED', 'Mikko''s open offer was filled by the direct assignment ("Vuoro on jo täytetty")');
reset role;

-- ---------------------------------------------------------------- expiry and withdrawal
select pg_temp.login(:'dispatcher');
set local role authenticated;
select lives_ok($$select public.create_offers('v-03', array['c-elina'], array['x'])$$, 'v-03 offered to Elina');
reset role;
update public.offers set expires_at = now() - interval '1 minute' where visit_id = 'v-03';
select pg_temp.login(:'mikko');
set local role authenticated;
select lives_ok($$select public.expire_offers()$$, 'any signed-in screen can trigger expiry');
reset role;
select is((select status from public.offers where visit_id = 'v-03'), 'expired', 'the offer expired');
select is((select count(*) from public.activity_log where type = 'offer_expired' and visit_id = 'v-03')::int, 1, 'and it is logged once');

select pg_temp.login(:'dispatcher');
set local role authenticated;
select throws_ok($$select public.withdraw_offers('v-03')$$, 'P0001', 'NO_OPEN_OFFERS', 'nothing open to withdraw');
select lives_ok($$select public.create_offers('v-03', array['c-elina'], array['x'])$$, 'a new round after expiry is fine');
select lives_ok($$select public.escalate_visit('v-03')$$, 'the dispatcher escalates it instead');
select is((select status from public.offers where visit_id = 'v-03' order by id desc limit 1), 'withdrawn',
  'escalating withdraws the open offer');

-- ---------------------------------------------------------------- supervisor: escalations
select throws_ok($$select public.resolve_escalation('v-03', 'external')$$, 'P0001', 'FORBIDDEN', 'a dispatcher cannot decide escalations');
reset role;

select pg_temp.login(:'supervisor');
set local role authenticated;
select lives_ok($$select public.resolve_escalation('v-03', 'cancelled', 'Hei, peruutamme')$$, 'the supervisor cancels v-03');
select is((select status from public.visits where id = 'v-03'), 'cancelled', 'v-03 is cancelled');
select is((select count(*) from public.outbox where kind = 'customer' and body = 'Hei, peruutamme')::int, 1, 'with a customer message draft');
select throws_ok($$select public.resolve_escalation('v-02', 'deleted')$$, 'P0001', 'BAD_REQUEST', 'only the two known outcomes');
reset role;

-- ---------------------------------------------------------------- supervisor: overrides (fresh day)
select private.reset_to_seed();
select pg_temp.login(:'dispatcher');
set local role authenticated;
select lives_ok($$select public.report_sick('c-aino')$$, 'fresh day: Aino is sick');
select lives_ok($$select public.assign_visit('v-03', 'c-leena', 'Hei Leena', 'Tuttu asiakas, suostui')$$, 'v-03 to Leena with an override');
select throws_ok($$select public.approve_override('v-03')$$, 'P0001', 'FORBIDDEN', 'a dispatcher cannot approve overrides');
reset role;

select pg_temp.login(:'supervisor');
set local role authenticated;
select lives_ok($$select public.approve_override('v-03')$$, 'the supervisor approves');
select is((select status || ' ' || override_approved_by::text from public.visits where id = 'v-03'),
  'covered ' || :'supervisor', 'covered, and the approver is recorded');
select ok(public.undo_last(), 'the supervisor can undo it');
select lives_ok($$select public.reject_override('v-03', 'Hei Leena, ei sinulle')$$, 'and reject instead');
select is((select coalesce(cleaner_id, '-') || ' ' || status || ' ' || original_cleaner_id from public.visits where id = 'v-03'),
  '- uncovered c-aino', 'rejected: back to uncovered for the dispatcher');
select is((select recipient_name from public.outbox where body = 'Hei Leena, ei sinulle'), 'Leena Virtanen', 'Leena gets a message draft');
reset role;

select is((select count(*) from cron.job where jobname = 'vuorokone-expire-offers')::int, 1, 'offer expiry runs every minute as a backstop');

select finish();
rollback;
