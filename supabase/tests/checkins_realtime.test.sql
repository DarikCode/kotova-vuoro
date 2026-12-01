-- Database tests for step 9: check-in / check-out and the live-update counter.
-- Run: npm run test:db  (needs the local stack: npx supabase start)
begin;
create extension if not exists pgtap with schema extensions;
select plan(26);

\set dispatcher '00000000-0000-4000-a000-000000000001'
\set aino '00000000-0000-4000-a000-000000000003'
\set mikko '00000000-0000-4000-a000-000000000004'

create function pg_temp.login(uid text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
end;
$$;

-- The counter before anything happens in this test (which is one transaction).
create temp table v0 as select version from public.sync_state;
grant select on v0 to authenticated;
select private.reset_to_seed();

-- ---------------------------------------------------------------- anonymous
set local role anon;
select throws_ok('select * from public.check_ins', '42501', null, 'anonymous visitors cannot read check-ins');
select throws_ok('select * from public.sync_state', '42501', null, 'anonymous visitors cannot read the sync counter');
select throws_ok($$select public.check_in('v-01')$$, '42501', null, 'anonymous visitors cannot check in');
reset role;

-- ---------------------------------------------------------------- staff can't check in for someone
select pg_temp.login(:'dispatcher');
set local role authenticated;
select throws_ok($$select public.check_in('v-01')$$, 'P0001', 'FORBIDDEN', 'a dispatcher cannot check in on a cleaner''s behalf');
reset role;

-- ---------------------------------------------------------------- Aino
select pg_temp.login(:'aino');
set local role authenticated;
select throws_ok($$select public.check_in('v-05')$$, 'P0001', 'NOT_FOUND', 'someone else''s visit looks like a missing one');
select throws_ok($$select public.check_out('v-01')$$, 'P0001', 'NOT_CHECKED_IN', 'cannot check out before checking in');
select lives_ok($$select public.check_in('v-01')$$, 'Aino checks in to her first visit');
select throws_ok($$select public.check_in('v-01')$$, 'P0001', 'ALREADY_CHECKED_IN', 'the same visit cannot be started twice');
select throws_ok($$select public.check_in('v-02')$$, 'P0001', 'OTHER_VISIT_OPEN', 'one visit at a time');
select throws_ok($$insert into public.check_ins (visit_id, cleaner_id) values ('v-02', 'c-aino')$$, '42501', null,
  'nobody can write check-ins directly');
select is((select count(*) from public.check_ins)::int, 1, 'she sees her own check-in');
select is((select version from public.sync_state), (select version + 1 from v0), 'a cleaner can read the sync counter, and it moved');
select throws_ok($$update public.sync_state set version = 0 where id$$, '42501', null, 'nobody can change the counter directly');
reset role;

-- ---------------------------------------------------------------- Mikko can't see Aino's check-in
select pg_temp.login(:'mikko');
set local role authenticated;
select is((select count(*) from public.check_ins)::int, 0, 'a cleaner cannot see colleagues'' check-ins');
select throws_ok($$select public.check_out('v-01')$$, 'P0001', 'NOT_CHECKED_IN', 'a cleaner cannot check out someone else''s visit');
reset role;

-- ---------------------------------------------------------------- sick while a visit is in progress
select pg_temp.login(:'aino');
set local role authenticated;
select lives_ok($$select public.report_sick('c-aino', 'kuume')$$, 'Aino reports sick while at a customer');
select is((select count(*) from public.visits)::int, 1, 'only the visit in progress stays hers');
select throws_ok($$select public.check_in('v-02')$$, 'P0001', 'NOT_FOUND', 'the freed visits are no longer hers');
select lives_ok($$select public.check_out('v-01')$$, 'she can still finish the visit she is at');
reset role;

select pg_temp.login(:'dispatcher');
set local role authenticated;
select is((select status from public.visits where id = 'v-01'), 'warning', 'the visit in progress is flagged for the supervisor');
select is((select count(*) from public.visits where status = 'uncovered')::int, 3, 'her other 3 visits are uncovered');
select is((select count(*) from public.check_ins where out_at is not null)::int, 1, 'staff see the finished check-in');

-- Undo is shared: it also reverts check-ins (the last action was her check-out).
select ok(public.undo_last(), 'undo works');
select is((select count(*) from public.check_ins where out_at is null)::int, 1, 'undo reopened the check-in');
reset role;

-- ---------------------------------------------------------------- live updates
-- Reset, check-ins, a sick report and an undo all happened in this one
-- transaction: open screens get exactly one "something changed" event.
select is((select version from public.sync_state), (select version + 1 from v0), 'one transaction bumps the counter exactly once');
select is(
  (select count(*) from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'sync_state')::int,
  1, 'the sync counter is published to Supabase Realtime');

select finish();
rollback;
