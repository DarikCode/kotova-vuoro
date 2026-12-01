-- Vuorokone foundation (Phase 0): companies, people, roles, invitations and
-- an activity log. Every table carries a company id and is protected by
-- row-level security; all writes go through the functions at the end, which
-- check the caller's role and record what they did.

create extension if not exists citext with schema extensions;

create schema if not exists private;
revoke all on schema private from public;
-- Policies call the helper functions below as the signed-in user.
grant usage on schema private to authenticated;
-- The sign-up hook runs as the auth server's own database user.
grant usage on schema private to supabase_auth_admin;

create type public.app_role as enum ('owner', 'admin', 'dispatcher', 'supervisor', 'cleaner');

-- --------------------------------------------------------------------------
-- Tables
-- --------------------------------------------------------------------------

create function private.is_time_zone(tz text) returns boolean
language plpgsql immutable as $$
begin
  perform now() at time zone tz;
  return true;
exception when others then
  return false;
end;
$$;

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 120),
  country text not null default 'FI' check (country ~ '^[A-Z]{2}$'),
  time_zone text not null default 'Europe/Helsinki' check (private.is_time_zone(time_zone)),
  locale text not null default 'fi' check (locale in ('fi', 'en', 'sv')),
  created_at timestamptz not null default now()
);

-- One profile per person, shared by every company they belong to.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email extensions.citext not null unique,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 80),
  locale text not null default 'fi' check (locale in ('fi', 'en', 'sv')),
  created_at timestamptz not null default now()
);

create table public.memberships (
  company_id uuid not null references public.companies (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  roles public.app_role[] not null check (cardinality(roles) between 1 and 5),
  created_at timestamptz not null default now(),
  primary key (company_id, user_id)
);
create index memberships_user_idx on public.memberships (user_id);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  email extensions.citext not null check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  display_name text not null check (char_length(btrim(display_name)) between 1 and 80),
  roles public.app_role[] not null check (cardinality(roles) between 1 and 5),
  invited_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz,
  revoked_at timestamptz
);
-- At most one open invitation per company and address.
create unique index invitations_one_open on public.invitations (company_id, email)
  where accepted_at is null and revoked_at is null;

create table public.activity_log (
  id bigint generated always as identity primary key,
  company_id uuid not null references public.companies (id) on delete cascade,
  actor uuid references public.profiles (id) on delete set null,
  kind text not null check (kind in (
    'member.invited', 'member.joined', 'member.roles_changed', 'member.removed',
    'invitation.revoked', 'company.updated'
  )),
  subject text check (subject is null or char_length(subject) <= 200),
  data jsonb not null default '{}',
  at timestamptz not null default now()
);
create index activity_log_company_at_idx on public.activity_log (company_id, at desc);

-- --------------------------------------------------------------------------
-- Who is asking: helpers used by the policies and functions
-- --------------------------------------------------------------------------

create function private.my_roles(company uuid) returns public.app_role[]
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select m.roles from public.memberships m where m.company_id = company and m.user_id = (select auth.uid())),
    '{}'::public.app_role[]
  );
$$;

create function private.is_member(company uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships m where m.company_id = company and m.user_id = (select auth.uid())
  );
$$;

create function private.has_any_role(company uuid, wanted public.app_role[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.my_roles(company) && wanted;
$$;

create function private.shares_company(other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.memberships mine
    join public.memberships theirs on theirs.company_id = mine.company_id
    where mine.user_id = (select auth.uid()) and theirs.user_id = other
  );
$$;

create function private.log(company uuid, kind text, subject text, data jsonb default '{}')
returns void language sql security definer set search_path = '' as $$
  insert into public.activity_log (company_id, actor, kind, subject, data)
  values (company, (select auth.uid()), kind, left(subject, 200), data);
$$;

create function private.fail(code text) returns void
language plpgsql as $$
begin
  raise exception using errcode = 'P0001', message = code;
end;
$$;

revoke all on all functions in schema private from public;
grant execute on function private.my_roles(uuid), private.is_member(uuid),
  private.has_any_role(uuid, public.app_role[]), private.shares_company(uuid) to authenticated;

-- --------------------------------------------------------------------------
-- Row-level security: read access only; writes go through functions
-- --------------------------------------------------------------------------

alter table public.companies enable row level security;
alter table public.profiles enable row level security;
alter table public.memberships enable row level security;
alter table public.invitations enable row level security;
alter table public.activity_log enable row level security;

revoke all on public.companies, public.profiles, public.memberships, public.invitations, public.activity_log
  from anon, authenticated;
grant select on public.companies, public.profiles, public.memberships, public.invitations, public.activity_log
  to authenticated;
grant update (display_name, locale) on public.profiles to authenticated;

create policy "members read their company" on public.companies
  for select to authenticated using (private.is_member(id));

create policy "read own profile and colleagues" on public.profiles
  for select to authenticated using (id = (select auth.uid()) or private.shares_company(id));

create policy "edit own profile" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "members see who belongs to their company" on public.memberships
  for select to authenticated using (private.is_member(company_id));

create policy "owners and admins see invitations" on public.invitations
  for select to authenticated using (private.has_any_role(company_id, '{owner,admin}'));

create policy "office leads read the activity log" on public.activity_log
  for select to authenticated using (private.has_any_role(company_id, '{owner,admin,supervisor}'));

-- --------------------------------------------------------------------------
-- Actions
-- --------------------------------------------------------------------------

-- Invite someone by email. Only owners may hand out the owner role.
create function public.invite_member(
  p_company uuid, p_email text, p_display_name text, p_roles public.app_role[]
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_email extensions.citext := lower(btrim(p_email));
  v_id uuid;
begin
  if not private.has_any_role(p_company, '{owner,admin}') then perform private.fail('not_allowed'); end if;
  if p_roles is null or cardinality(p_roles) = 0 then perform private.fail('invalid_roles'); end if;
  if 'owner' = any (p_roles) and not private.has_any_role(p_company, '{owner}') then
    perform private.fail('not_allowed');
  end if;
  if exists (
    select 1 from public.memberships m join public.profiles p on p.id = m.user_id
    where m.company_id = p_company and p.email = v_email
  ) then perform private.fail('already_member'); end if;
  -- A stale (expired) invitation is replaced by the new one.
  update public.invitations set revoked_at = now()
  where company_id = p_company and email = v_email and accepted_at is null and revoked_at is null
    and expires_at <= now();
  if exists (
    select 1 from public.invitations
    where company_id = p_company and email = v_email and accepted_at is null and revoked_at is null
  ) then perform private.fail('already_invited'); end if;

  insert into public.invitations (company_id, email, display_name, roles, invited_by)
  values (p_company, v_email, btrim(p_display_name), (select array_agg(distinct r order by r) from unnest(p_roles) r), auth.uid())
  returning id into v_id;
  perform private.log(p_company, 'member.invited', v_email::text, jsonb_build_object('roles', p_roles));
  return v_id;
end;
$$;

create function public.revoke_invitation(p_invitation uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v public.invitations;
begin
  select * into v from public.invitations where id = p_invitation;
  if not found or not private.has_any_role(v.company_id, '{owner,admin}') then perform private.fail('not_found'); end if;
  if v.accepted_at is not null or v.revoked_at is not null then perform private.fail('not_open'); end if;
  update public.invitations set revoked_at = now() where id = p_invitation;
  perform private.log(v.company_id, 'invitation.revoked', v.email::text);
end;
$$;

-- Called right after sign-in: turns the signed-in person's open invitations
-- into memberships. Returns how many companies they joined.
create function public.accept_invitations() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_email extensions.citext;
  v record;
  v_count integer := 0;
begin
  if v_uid is null then perform private.fail('not_signed_in'); end if;
  select lower(u.email) into v_email from auth.users u where u.id = v_uid;

  for v in
    select * from public.invitations
    where email = v_email and accepted_at is null and revoked_at is null and expires_at > now()
    order by created_at
    -- Two sign-in tabs at once: each invitation is taken by exactly one of them.
    for update skip locked
  loop
    insert into public.profiles (id, email, display_name)
    values (v_uid, v_email, v.display_name)
    on conflict do nothing;

    insert into public.memberships (company_id, user_id, roles)
    values (v.company_id, v_uid, v.roles)
    on conflict (company_id, user_id) do update
      set roles = (select array_agg(distinct r order by r) from unnest(public.memberships.roles || excluded.roles) r);

    update public.invitations set accepted_at = now() where id = v.id;
    perform private.log(v.company_id, 'member.joined', v_email::text, jsonb_build_object('roles', v.roles));
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

create function private.owner_count(company uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.memberships where company_id = company and 'owner' = any (roles);
$$;

-- Change a member's roles. Only owners can give or take the owner role,
-- and a company always keeps at least one owner.
create function public.set_member_roles(p_company uuid, p_user uuid, p_roles public.app_role[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_old public.app_role[];
  v_new public.app_role[];
begin
  if not private.has_any_role(p_company, '{owner,admin}') then perform private.fail('not_allowed'); end if;
  if p_roles is null or cardinality(p_roles) = 0 then perform private.fail('invalid_roles'); end if;
  select roles into v_old from public.memberships where company_id = p_company and user_id = p_user;
  if not found then perform private.fail('not_found'); end if;
  v_new := (select array_agg(distinct r order by r) from unnest(p_roles) r);
  if ('owner' = any (v_old)) <> ('owner' = any (v_new)) and not private.has_any_role(p_company, '{owner}') then
    perform private.fail('not_allowed');
  end if;
  if 'owner' = any (v_old) and not 'owner' = any (v_new) and private.owner_count(p_company) <= 1 then
    perform private.fail('last_owner');
  end if;
  update public.memberships set roles = v_new where company_id = p_company and user_id = p_user;
  perform private.log(p_company, 'member.roles_changed',
    (select display_name from public.profiles where id = p_user),
    jsonb_build_object('from', v_old, 'to', v_new));
end;
$$;

create function public.remove_member(p_company uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_roles public.app_role[];
begin
  if not private.has_any_role(p_company, '{owner,admin}') then perform private.fail('not_allowed'); end if;
  select roles into v_roles from public.memberships where company_id = p_company and user_id = p_user;
  if not found then perform private.fail('not_found'); end if;
  if 'owner' = any (v_roles) and not private.has_any_role(p_company, '{owner}') then perform private.fail('not_allowed'); end if;
  if 'owner' = any (v_roles) and private.owner_count(p_company) <= 1 then perform private.fail('last_owner'); end if;
  perform private.log(p_company, 'member.removed', (select display_name from public.profiles where id = p_user));
  delete from public.memberships where company_id = p_company and user_id = p_user;
end;
$$;

create function public.update_company(p_company uuid, p_name text, p_time_zone text, p_locale text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.has_any_role(p_company, '{owner,admin}') then perform private.fail('not_allowed'); end if;
  if not private.is_time_zone(p_time_zone) then perform private.fail('invalid_time_zone'); end if;
  update public.companies set name = btrim(p_name), time_zone = p_time_zone, locale = p_locale where id = p_company;
  perform private.log(p_company, 'company.updated', btrim(p_name));
end;
$$;

revoke all on function public.invite_member(uuid, text, text, public.app_role[]), public.revoke_invitation(uuid),
  public.accept_invitations(), public.set_member_roles(uuid, uuid, public.app_role[]), public.remove_member(uuid, uuid),
  public.update_company(uuid, text, text, text) from public, anon;
grant execute on function public.invite_member(uuid, text, text, public.app_role[]), public.revoke_invitation(uuid),
  public.accept_invitations(), public.set_member_roles(uuid, uuid, public.app_role[]), public.remove_member(uuid, uuid),
  public.update_company(uuid, text, text, text) to authenticated;

-- --------------------------------------------------------------------------
-- Sign-up hook: only invited addresses may create an account
-- --------------------------------------------------------------------------

create function private.before_user_created(event jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_email text := lower(btrim(event -> 'user' ->> 'email'));
begin
  if exists (
    select 1 from public.invitations
    where email = v_email::extensions.citext and accepted_at is null and revoked_at is null and expires_at > now()
  ) then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object('error', jsonb_build_object(
    'http_code', 403,
    'message', 'This email address has not been invited to Vuorokone. Ask your office for an invitation.'
  ));
end;
$$;

revoke all on function private.before_user_created(jsonb) from public, anon, authenticated;
grant execute on function private.before_user_created(jsonb) to supabase_auth_admin;
