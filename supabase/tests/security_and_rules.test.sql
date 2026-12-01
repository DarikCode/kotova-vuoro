-- Database tests (pgTAP). Run: npm run test:db  (needs the local stack: npx supabase start)
begin;
create extension if not exists pgtap with schema extensions;
select plan(37);

-- Demo users (see migration 0004)
-- Start from the demo's starting day (inside this rolled-back transaction),
-- whatever state the local database was left in.
select private.reset_to_seed();

\set dispatcher '00000000-0000-4000-a000-000000000001'
\set supervisor '00000000-0000-4000-a000-000000000002'
\set aino '00000000-0000-4000-a000-000000000003'

create function pg_temp.login(uid text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
end;
$$;

-- ---------------------------------------------------------------- anonymous
set local role anon;
select throws_ok('select * from public.visits', '42501', null, 'anonymous visitors cannot read visits');
select throws_ok($$select public.reset_demo()$$, '42501', null, 'anonymous visitors cannot call actions');
reset role;

-- ---------------------------------------------------------------- cleaner (Aino)
select pg_temp.login(:'aino');
set local role authenticated;
select is((select count(*) from public.visits)::int, 4, 'a cleaner sees only her own visits');
select is((select count(*) from public.customers)::int, 4, 'a cleaner sees only her own customers');
select is((select count(*) from public.customer_contacts)::int, 0, 'a cleaner cannot see customer phone numbers');
select is((select count(*) from public.cleaner_contacts)::int, 0, 'a cleaner cannot see colleagues'' phone numbers');
select is((select count(*) from public.cleaners)::int, 1, 'a cleaner sees only herself in the cleaner list');
select is((select count(*) from public.outbox)::int, 0, 'a cleaner cannot read the outbox');
select throws_ok($$update public.visits set cleaner_id = null where id = 'v-01'$$, '42501', null, 'nobody can update tables directly');
select throws_ok($$select public.assign_visit('v-01', 'c-mikko', 'x')$$, 'P0001', 'FORBIDDEN', 'a cleaner cannot assign visits');
select throws_ok($$select public.report_sick('c-mikko')$$, 'P0001', 'FORBIDDEN', 'a cleaner cannot report someone else sick');
select lives_ok($$select public.report_sick('c-aino', 'kuume')$$, 'a cleaner can report herself sick');
select is((select count(*) from public.visits)::int, 0, 'after reporting sick her visits are no longer hers');
reset role;

-- ---------------------------------------------------------------- dispatcher
select pg_temp.login(:'dispatcher');
set local role authenticated;
select is((select count(*) from public.visits where status = 'uncovered')::int, 4, 'Aino''s 4 visits are uncovered');
select is((select count(*) from public.customer_contacts)::int, 16, 'staff see customer phone numbers');
reset role;

-- Rule engine (same expectations as tests/unit/logic.test.ts)
select is(private.rule_violations('v-01', 'c-mikko'), '{}'::text[], 'A: Mikko is eligible for v-01');
select is(private.rule_violations('v-01', 'c-tuomas'), '{DAILY_REST}'::text[], 'B: Tuomas breaks only the 11 h rest rule');
select is(private.rule_violations('v-02', 'c-jari'), '{OVERLAP}'::text[], 'C: Jari overlaps at 10:30');
select is(private.rule_violations('v-02', 'c-jari', 750), '{}'::text[], 'C: Jari fits the move-out at 12:30');
select is(private.rule_violations('v-02', 'c-mikko'), '{SKILL,OVERLAP}'::text[], 'Mikko lacks the skill and is busy');
select is(private.rule_violations('v-03', 'c-leena'), '{WEEKLY_LIMIT}'::text[], 'D: Leena would exceed her weekly hours');
select is(private.rule_violations('v-01', 'c-aino'), '{ABSENT}'::text[], 'a sick cleaner is never eligible');

select pg_temp.login(:'dispatcher');
set local role authenticated;
select throws_ok($$select public.assign_visit('v-02', 'c-mikko', 'x', 'Ei muuta vaihtoehtoa')$$, 'P0001', 'RULE_BLOCKED',
  'a hard rule cannot be overridden, even with a reason');
select throws_ok($$select public.assign_visit('v-03', 'c-leena', 'x', 'ok')$$, 'P0001', 'OVERRIDE_REASON_REQUIRED',
  'an override needs a reason of at least 5 characters');
select lives_ok($$select public.assign_visit('v-03', 'c-leena', 'Hei Leena', 'Tuttu asiakas, suostui')$$, 'override with a reason works');
select is((select status from public.visits where id = 'v-03'), 'warning', 'an override is marked for review');
select lives_ok($$select public.assign_visit('v-01', 'c-mikko', 'Hei Mikko')$$, 'a normal assignment works');
select throws_ok($$select public.assign_visit('v-01', 'c-elina', 'x')$$, 'P0001', 'NOT_ASSIGNABLE',
  'a covered visit cannot be assigned again (stale screen)');
select is((select count(*) from public.outbox where kind = 'sms' and phone like '+358 40 000 00%')::int, 2,
  'each assignment stores an SMS draft with the cleaner''s fictional number');
select throws_ok($$select public.shift_visit('v-02', 360, 'x')$$, 'P0001', 'IN_THE_PAST', 'cannot move a visit into the past');
select throws_ok($$select public.shift_visit('v-02', 1080, 'x')$$, 'P0001', 'OUTSIDE_WORKDAY', 'cannot move a visit past 20:00');
reset role;

-- The database itself refuses double booking, even for a superuser bypassing the functions.
select throws_ok($$update public.visits set cleaner_id = 'c-mikko', status = 'planned' where id = 'v-02'$$, '23P01', null,
  'the no_double_booking constraint blocks overlapping visits');

-- Undo and reset
select pg_temp.login(:'dispatcher');
set local role authenticated;
select ok(public.undo_last(), 'undo reverts the last action');
select lives_ok($$select public.reset_demo()$$, 'reset restores the demo day');
reset role;

select is(
  (select count(*) from public.visits where status = 'planned')::int
  + (select count(*) from public.absences)::int * 100
  + (select count(*) from public.activity_log)::int * 100,
  16, 'after reset: 16 planned visits, no absences, empty log');

-- Shared demo accounts: nobody can lock the others out.
select throws_ok($$update auth.users set encrypted_password = 'x' where email = 'aino@vuorokone.example'$$, 'P0001',
  'Demo accounts cannot be changed', 'demo passwords cannot be changed');
select is((select count(*) from cron.job where jobname = 'vuorokone-nightly-reset')::int, 1, 'the nightly reset is scheduled');

select finish();
rollback;
