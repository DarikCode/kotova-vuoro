-- Database tests for profile photos (pgTAP). Run: npm run test:db
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

\set co '7b000000-0000-4000-a000-000000000001'
\set other_co '7b000000-0000-4000-a000-000000000002'
\set ann '7b000000-0000-4000-b000-000000000001'
\set bea '7b000000-0000-4000-b000-000000000002'
\set out '7b000000-0000-4000-b000-000000000003'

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

-- Deletes normally come through the Storage API, which sets this first;
-- the access rules below decide what each person may delete.
set local storage.allow_delete_query = 'true';

insert into public.companies (id, name) values (:'co', 'Photo Test Oy'), (:'other_co', 'Elsewhere Oy');
select pg_temp.person(:'ann', 'ann@photo.example', 'Ann Admin', :'co', '{admin}');
select pg_temp.person(:'bea', 'bea@photo.example', 'Bea Siivooja', :'co', '{cleaner}');
select pg_temp.person(:'out', 'out@photo.example', 'Otto Outsider', :'other_co', '{cleaner}');

select is((select public from storage.buckets where id = 'avatars'), false, 'the photo bucket is private');

-- ------------------------------------------------------------------ adding
select pg_temp.login(:'bea');
set local role authenticated;
select lives_ok(format($$insert into storage.objects (bucket_id, name, owner_id) values ('avatars', '%s/one.jpg', '%s')$$, :'bea', :'bea'),
  'a person adds a photo to their own folder');
select throws_ok(format($$insert into storage.objects (bucket_id, name) values ('avatars', '%s/one.jpg')$$, :'ann'), '42501', null,
  'but not to a colleague''s folder');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('avatars', 'loose.jpg')$$, '42501', null,
  'nor outside any folder');
select lives_ok(format($$update public.profiles set avatar_path = '%s/one.jpg' where id = auth.uid()$$, :'bea'),
  'and points their profile at it');
select throws_ok(format($$update public.profiles set avatar_path = '%s/one.jpg' where id = auth.uid()$$, :'ann'), '23514', null,
  'a profile can only point into its own folder');
select is((select count(*) from public.profiles where id = :'ann' and avatar_path is not null)::int, 0,
  'nobody sets a colleague''s photo');
reset role;

-- ------------------------------------------------------------------ seeing
select pg_temp.login(:'ann');
set local role authenticated;
select is((select count(*) from storage.objects where bucket_id = 'avatars' and name like :'bea' || '/%')::int, 1,
  'a colleague can open the photo');
select is((select avatar_path from public.profiles where id = :'bea'), :'bea' || '/one.jpg', 'and sees where it is');
delete from storage.objects where bucket_id = 'avatars' and name like :'bea' || '/%';
reset role;
select is((select count(*) from storage.objects where bucket_id = 'avatars' and name like :'bea' || '/%')::int, 1,
  'but cannot remove it');

select pg_temp.login(:'out');
set local role authenticated;
select is((select count(*) from storage.objects where bucket_id = 'avatars' and name like :'bea' || '/%')::int, 0,
  'someone from another company cannot open it');
reset role;

-- ------------------------------------------------------------------ removing
select pg_temp.login(:'bea');
set local role authenticated;
select lives_ok($$update public.profiles set avatar_path = null where id = auth.uid()$$, 'a person takes their photo off');
delete from storage.objects where bucket_id = 'avatars' and name like auth.uid()::text || '/%';
reset role;
select is((select count(*) from storage.objects where bucket_id = 'avatars' and name like :'bea' || '/%')::int, 0,
  'and removes the file');

select is(private.avatar_owner('../etc/passwd'), null, 'a name outside the layout belongs to nobody');

select * from finish();
rollback;
