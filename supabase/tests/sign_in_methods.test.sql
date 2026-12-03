-- Database tests for the sign-in phone number, passkeys and QR sign-in (pgTAP). Run: npm run test:db
begin;
create extension if not exists pgtap with schema extensions;
select plan(25);

\set co '7a000000-0000-4000-a000-000000000001'
\set ann '7a000000-0000-4000-b000-000000000001'
\set bea '7a000000-0000-4000-b000-000000000002'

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

insert into public.companies (id, name) values (:'co', 'Sign-in Test Oy');
select pg_temp.person(:'ann', 'ann@signin.example', 'Ann Admin', :'co', '{admin}');
select pg_temp.person(:'bea', 'bea@signin.example', 'Bea Siivooja', :'co', '{cleaner}');

-- ------------------------------------------------------------------ phone number
select pg_temp.login(:'ann');
set local role authenticated;
select lives_ok($$select public.set_sign_in_phone('+358401112233')$$, 'a person saves their own sign-in number');
select is((select phone from public.sign_in_phones), '+358401112233', 'and sees it');
select lives_ok($$select public.set_sign_in_phone('+358401112244')$$, 'and can change it');
select is((select count(*) from public.sign_in_phones)::int, 1, 'one number per person');
select throws_ok($$select public.set_sign_in_phone('0401112233')$$, 'P0001', 'invalid_input', 'only international numbers');
select throws_ok($$insert into public.sign_in_phones (user_id, phone) values (auth.uid(), '+358409999999')$$, '42501', null,
  'the table is only written through the function');
reset role;

select pg_temp.login(:'bea');
set local role authenticated;
select is((select count(*) from public.sign_in_phones)::int, 0, 'colleagues cannot see the number');
select throws_ok($$select public.set_sign_in_phone('+358401112244')$$, 'P0001', 'duplicate', 'nor take it');
select lives_ok($$select public.set_sign_in_phone('+358405556677')$$, 'their own number is fine');
reset role;

select is(public.srv_phone_account('+358401112244'), 'ann@signin.example', 'the server finds the account for a number');
select is(public.srv_phone_account('+358400000000'), null, 'and nothing for an unknown number');
select public.srv_sign_in_failed('phone:+358401112244') from generate_series(1, 5);
select throws_ok($$select public.srv_phone_account('+358401112244')$$, 'P0001', 'rate_limited', 'five failed tries stop the number for a while');

select pg_temp.login(:'bea');
set local role authenticated;
select lives_ok($$select public.set_sign_in_phone(null)$$, 'a person removes their number');
reset role;
select is((select count(*) from public.sign_in_phones where user_id = :'bea')::int, 0, 'and it is gone');

-- ------------------------------------------------------------------ passkeys
insert into public.passkeys (user_id, credential_id, public_key, device_name) values
  (:'ann', 'cred-ann', 'pk-ann', 'Mac'),
  (:'bea', 'cred-bea', 'pk-bea', 'iPhone');
select id as bea_key from public.passkeys where credential_id = 'cred-bea' \gset
select pg_temp.login(:'ann');
set local role authenticated;
select is((select array_agg(device_name) from public.passkeys), '{Mac}', 'people see only their own passkeys');
select throws_ok($$select public_key from public.passkeys$$, '42501', null, 'never the keys themselves');
delete from public.passkeys where id = :'bea_key';
reset role;
select is((select count(*) from public.passkeys)::int, 2, 'and cannot remove a colleague''s');

-- ------------------------------------------------------------------ QR sign-in
select public.srv_qr_start(private.sha256('poll-1'), private.sha256('code-1'), 42, '{17,42,88}', 'Mozilla/5.0 (Macintosh)') as qr1 \gset
select public.srv_qr_start(private.sha256('poll-2'), private.sha256('code-2'), 55, '{55,23,71}', 'test') as qr2 \gset

select pg_temp.login(:'bea');
set local role authenticated;
select is((select status from public.qr_sign_in_info(:'qr1', 'code-1')), 'pending', 'the phone sees a waiting sign-in');
select throws_ok(format($$select public.qr_sign_in_info(%L, 'wrong')$$, :'qr1'), 'P0001', 'not_found', 'only with the code from the QR');
select public.approve_qr_sign_in(:'qr2', 'code-2', 23);
select is((select status from public.qr_sign_in_info(:'qr2', 'code-2')), 'rejected', 'a wrong number ends the request');
select throws_ok(format($$select public.approve_qr_sign_in(%L, 'code-2', 55)$$, :'qr2'), 'P0001', 'not_open', 'for good');
select public.approve_qr_sign_in(:'qr1', 'code-1', 42);
reset role;

select results_eq(format($$select status, user_id from public.srv_qr_poll(%L, %L)$$, :'qr1', private.sha256('poll-1')),
  format($$values ('approved'::text, %L::uuid)$$, :'bea'), 'the waiting screen learns who approved');
select is((select status from public.srv_qr_poll(:'qr1', private.sha256('poll-1'))), 'used', 'only once');
select is((select status from public.srv_qr_poll(:'qr1', private.sha256('poll-x'))), 'unknown', 'and only with its own secret');

-- ------------------------------------------------------------------ server-only calls
select pg_temp.login(:'ann');
set local role authenticated;
select throws_ok($$select public.srv_phone_account('+358401112244')$$, '42501', null, 'people cannot look up accounts by number');
reset role;

select * from finish();
rollback;
