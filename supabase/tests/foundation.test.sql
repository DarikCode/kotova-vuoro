-- Database tests for the foundation (pgTAP). Run: npm run test:db
-- Everything happens inside one transaction that is rolled back at the end.
begin;
create extension if not exists pgtap with schema extensions;
select plan(41);

-- Two companies, so we can prove that neither can see the other.
\set kotova '20000000-0000-4000-a000-000000000001'
\set other '20000000-0000-4000-a000-000000000002'
\set owner '20000000-0000-4000-b000-000000000001'
\set admin '20000000-0000-4000-b000-000000000002'
\set cleaner '20000000-0000-4000-b000-000000000003'
\set stranger '20000000-0000-4000-b000-000000000004'
\set newbie '20000000-0000-4000-b000-000000000005'

create function pg_temp.user(uid uuid, mail text) returns void language sql as $$
  insert into auth.users (instance_id, id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', mail,
          '{"provider":"email"}', '{}', now(), now());
$$;

create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
end;
$$;

insert into public.companies (id, name) values (:'kotova', 'Kotova Test Oy'), (:'other', 'Other Cleaning Oy');
select pg_temp.user(:'owner', 'owner@test.example');
select pg_temp.user(:'admin', 'admin@test.example');
select pg_temp.user(:'cleaner', 'cleaner@test.example');
select pg_temp.user(:'stranger', 'stranger@test.example');
select pg_temp.user(:'newbie', 'newbie@test.example');
insert into public.profiles (id, email, display_name) values
  (:'owner', 'owner@test.example', 'Olga Owner'),
  (:'admin', 'admin@test.example', 'Adam Admin'),
  (:'cleaner', 'cleaner@test.example', 'Cecilia Cleaner'),
  (:'stranger', 'stranger@test.example', 'Sam Stranger');
insert into public.memberships (company_id, user_id, roles) values
  (:'kotova', :'owner', '{owner}'),
  (:'kotova', :'admin', '{admin,dispatcher}'),
  (:'kotova', :'cleaner', '{cleaner}'),
  (:'other', :'stranger', '{owner}');

-- ------------------------------------------------------------------ anonymous
set local role anon;
select throws_ok('select * from public.companies', '42501', null, 'anonymous visitors cannot read companies');
select throws_ok($$select public.accept_invitations()$$, '42501', null, 'anonymous visitors cannot call actions');
reset role;

-- ------------------------------------------------------------------ isolation
select pg_temp.login(:'stranger');
set local role authenticated;
select is((select count(*) from public.companies)::int, 1, 'a member sees only their own company');
select is((select name from public.companies), 'Other Cleaning Oy', 'and it is the right one');
select is((select count(*) from public.memberships)::int, 1, 'they see no members of other companies');
select is((select count(*) from public.profiles)::int, 1, 'they see no people of other companies');
select throws_ok(format($$select public.invite_member(%L, 'x@test.example', 'X', '{cleaner}')$$, :'kotova'),
  'P0001', 'not_allowed', 'they cannot invite into another company');
reset role;

-- ------------------------------------------------------------------ cleaner
select pg_temp.login(:'cleaner');
set local role authenticated;
select is((select count(*) from public.memberships)::int, 3, 'a cleaner sees who works in their company');
select is((select count(*) from public.invitations)::int, 0, 'a cleaner cannot see invitations');
select is((select count(*) from public.activity_log)::int, 0, 'a cleaner cannot read the activity log');
select throws_ok(format($$select public.invite_member(%L, 'x@test.example', 'X', '{cleaner}')$$, :'kotova'),
  'P0001', 'not_allowed', 'a cleaner cannot invite people');
select throws_ok(format($$select public.set_member_roles(%L, %L, '{admin}')$$, :'kotova', :'cleaner'),
  'P0001', 'not_allowed', 'a cleaner cannot give themselves more roles');
select throws_ok(format($$update public.memberships set roles = '{owner}' where user_id = %L$$, :'cleaner'),
  '42501', null, 'nobody can write memberships directly');
select lives_ok($$update public.profiles set display_name = 'Cecilia C.' where id = auth.uid()$$,
  'anyone can edit their own name');
select is((select display_name from public.profiles where id = :'cleaner'), 'Cecilia C.', 'and the change is saved');
select throws_ok(format($$update public.profiles set email = 'other@test.example' where id = %L$$, :'cleaner'),
  '42501', null, 'nobody can change their email address directly');
update public.profiles set display_name = 'Hacked' where id = :'owner';
select is((select display_name from public.profiles where id = :'owner'), 'Olga Owner', 'nobody can edit someone else''s profile');
reset role;

-- ------------------------------------------------------------------ admin
select pg_temp.login(:'admin');
set local role authenticated;
select throws_ok(format($$select public.invite_member(%L, 'boss@test.example', 'Boss', '{owner}')$$, :'kotova'),
  'P0001', 'not_allowed', 'an admin cannot hand out the owner role');
select lives_ok(format($$select public.invite_member(%L, ' Newbie@Test.example ', 'Nina Newbie', '{cleaner,cleaner}')$$, :'kotova'),
  'an admin can invite a cleaner');
select is((select email::text from public.invitations), 'newbie@test.example', 'the address is stored trimmed and in lower case');
select is((select roles from public.invitations), '{cleaner}'::public.app_role[], 'duplicate roles are removed');
select throws_ok(format($$select public.invite_member(%L, 'newbie@test.example', 'Nina', '{cleaner}')$$, :'kotova'),
  'P0001', 'already_invited', 'the same address cannot be invited twice');
select throws_ok(format($$select public.invite_member(%L, 'cleaner@test.example', 'C', '{cleaner}')$$, :'kotova'),
  'P0001', 'already_member', 'an existing member cannot be invited again');
select throws_ok(format($$select public.invite_member(%L, 'y@test.example', 'Y', '{}')$$, :'kotova'),
  'P0001', 'invalid_roles', 'an invitation needs at least one role');
select throws_ok(format($$select public.remove_member(%L, %L)$$, :'kotova', :'owner'),
  'P0001', 'not_allowed', 'an admin cannot remove an owner');
select is((select count(*) from public.activity_log where kind = 'member.invited')::int, 1, 'the invitation is logged');
reset role;

-- ------------------------------------------------------------------ sign-up hook
select is(private.before_user_created('{"user":{"email":"Newbie@test.example"}}'), '{}'::jsonb,
  'an invited address may create an account');
select is((private.before_user_created('{"user":{"email":"random@test.example"}}') -> 'error' ->> 'http_code')::int, 403,
  'an uninvited address is refused');

-- ------------------------------------------------------------------ accepting
select pg_temp.login(:'newbie');
set local role authenticated;
select is(public.accept_invitations(), 1, 'the invited person joins on first sign-in');
select is((select roles from public.memberships where user_id = auth.uid()), '{cleaner}'::public.app_role[], 'with the invited roles');
select is((select display_name from public.profiles where id = auth.uid()), 'Nina Newbie', 'and the name from the invitation');
select is(public.accept_invitations(), 0, 'accepting again changes nothing');
reset role;
select is(private.before_user_created('{"user":{"email":"newbie@test.example"}}') -> 'error' ->> 'http_code', '403',
  'a used invitation no longer allows creating another account');

-- ------------------------------------------------------------------ owner
select pg_temp.login(:'owner');
set local role authenticated;
select is((select count(*) from public.invitations)::int, 1, 'owners see invitations (accepted ones too)');
select throws_ok(format($$select public.set_member_roles(%L, %L, '{admin}')$$, :'kotova', :'owner'),
  'P0001', 'last_owner', 'the last owner cannot drop the owner role');
select throws_ok(format($$select public.remove_member(%L, %L)$$, :'kotova', :'owner'),
  'P0001', 'last_owner', 'the last owner cannot be removed');
select lives_ok(format($$select public.set_member_roles(%L, %L, '{owner,admin}')$$, :'kotova', :'admin'),
  'an owner can make someone else an owner');
select lives_ok(format($$select public.set_member_roles(%L, %L, '{admin}')$$, :'kotova', :'owner'),
  'then step down themselves');
select lives_ok(format($$select public.update_company(%L, 'Kotova Oy', 'Europe/Stockholm', 'en')$$, :'kotova'),
  'an owner can update company settings');
select throws_ok(format($$select public.update_company(%L, 'Kotova Oy', 'Mars/Olympus', 'fi')$$, :'kotova'),
  'P0001', 'invalid_time_zone', 'an unknown time zone is refused');
select is((select count(*) from public.activity_log where company_id = :'kotova')::int, 5,
  'every change is in the activity log');
reset role;

select * from finish();
rollback;
