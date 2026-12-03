-- Database tests for planning more than four weeks ahead (pgTAP). Run: npm run test:db
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

\set co '78000000-0000-4000-a000-000000000001'
\set disp '78000000-0000-4000-b000-000000000001'
\set cust '78000000-0000-4000-e000-000000000001'
\set site '78000000-0000-4000-f000-000000000001'
\set daily '78000000-0000-4000-9000-000000000001'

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

insert into public.companies (id, name) values (:'co', 'Plan Ahead Oy');
select pg_temp.person(:'disp', 'disp@ahead.example', :'co', '{dispatcher}');
insert into public.customers (id, company_id, name) values (:'cust', :'co', 'Perhe Kaukana');
insert into public.sites (id, company_id, customer_id, address) values (:'site', :'co', :'cust', 'Kaukotie 1');
insert into public.agreements (id, company_id, site_id, kind, weekdays, start_min, duration_min, starts_on)
values (:'daily', :'co', :'site', 'weekly', '{1,2,3,4,5,6,7}', 480, 60, private.today(:'co'));
select private.today(:'co') as today \gset

select pg_temp.login(:'disp');
set local role authenticated;

select is(public.generate_visits(:'co', 10), 70, 'a dispatcher fills the next ten weeks');
select is((select max(on_date) from public.visits where agreement_id = :'daily'), (:'today'::date) + 69,
  'up to the last day of the tenth week');
select is((select planned_until from public.companies where id = :'co'), :'today'::date + 69, 'and the company remembers how far it planned');

update public.agreements set start_min = 600 where id = :'daily';
select is(public.apply_agreement_changes(:'daily'), 69, 'changing the agreement keeps all ten weeks (today is not rebuilt)');
select is((select count(*) from public.visits where agreement_id = :'daily' and on_date > (:'today'::date)
  and (starts_at at time zone 'Europe/Helsinki')::time = '10:00')::int, 69, 'every one of them at the new time');

reset role;
-- A company that has planned only two weeks still gets the usual four.
delete from public.visits where company_id = :'co' and on_date > (:'today'::date) + 13;
update public.companies set planned_until = (:'today'::date) + 13 where id = :'co';
select pg_temp.login(:'disp');
set local role authenticated;
select is(public.apply_agreement_changes(:'daily'), 28, 'never less than four weeks ahead');
reset role;

select * from finish();
rollback;
