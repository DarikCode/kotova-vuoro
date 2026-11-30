-- Fictional demo accounts. The password is a demo-only test value; it is
-- published in the README on purpose so evaluators can sign in.
-- Emails use the reserved .example top-level domain (RFC 2606): they can
-- never belong to a real person and never receive mail.

do $$
declare
  demo_password constant text := 'Vuorokone-demo-2026';
  u record;
begin
  for u in
    select * from (values
      ('00000000-0000-4000-a000-000000000001'::uuid, 'tyonjohto@vuorokone.example', 'dispatcher', null, 'Paula Paavola'),
      ('00000000-0000-4000-a000-000000000002'::uuid, 'esihenkilo@vuorokone.example', 'supervisor', null, 'Olli Ojala'),
      ('00000000-0000-4000-a000-000000000003'::uuid, 'aino@vuorokone.example', 'cleaner', 'c-aino', 'Aino Lehtinen'),
      ('00000000-0000-4000-a000-000000000004'::uuid, 'mikko@vuorokone.example', 'cleaner', 'c-mikko', 'Mikko Salonen')
    ) as t(id, email, role, cleaner_id, display_name)
  loop
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change
    ) values (
      '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email,
      extensions.crypt(demo_password, extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}', jsonb_build_object('display_name', u.display_name), now(), now(),
      '', '', '', ''
    );

    insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
    values (
      gen_random_uuid(), u.id, u.id::text, 'email',
      jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
      now(), now(), now()
    );

    insert into public.profiles (id, role, cleaner_id, display_name)
    values (u.id, u.role, u.cleaner_id, u.display_name);
  end loop;
end;
$$;

-- Demo accounts are shared by every evaluator, so nobody may change their
-- password or email (that would lock the others out).
create or replace function private.protect_demo_accounts()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.email like '%@vuorokone.example'
     and (new.encrypted_password is distinct from old.encrypted_password or new.email is distinct from old.email) then
    raise exception 'Demo accounts cannot be changed';
  end if;
  return new;
end;
$$;

create trigger protect_demo_accounts
before update on auth.users
for each row execute function private.protect_demo_accounts();
