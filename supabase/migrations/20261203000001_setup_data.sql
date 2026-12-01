-- Phase 1, slice 1: the setup data planning depends on.
-- Areas and travel times, skills, cleaner details, customers and their sites.
--
-- Every cross-table link is a composite (company_id, id) foreign key, so the
-- database guarantees that nothing ever points into another company.
-- Office roles read; owners and admins edit settings and people's details;
-- dispatchers (and owners/admins) edit customers and sites. Customers and
-- sites are archived, never deleted, so their history stays intact.

-- --------------------------------------------------------------------------
-- Activity log: allow the new kinds (domain.action)
-- --------------------------------------------------------------------------
alter table public.activity_log drop constraint activity_log_kind_check;
alter table public.activity_log add constraint activity_log_kind_check check (kind ~ '^[a-z_]+\.[a-z_]+$');

-- --------------------------------------------------------------------------
-- Role helpers
-- --------------------------------------------------------------------------
create function private.is_office(company uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.has_any_role(company, '{owner,admin,dispatcher,supervisor}');
$$;

create function private.can_plan(company uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.has_any_role(company, '{owner,admin,dispatcher}');
$$;

create function private.can_admin(company uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.has_any_role(company, '{owner,admin}');
$$;

revoke all on function private.is_office(uuid), private.can_plan(uuid), private.can_admin(uuid) from public;
grant execute on function private.is_office(uuid), private.can_plan(uuid), private.can_admin(uuid) to authenticated;

create function private.touch() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- --------------------------------------------------------------------------
-- Areas, travel times, skills
-- --------------------------------------------------------------------------
create table public.areas (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  created_at timestamptz not null default now(),
  unique (company_id, id)
);
create unique index areas_name_uq on public.areas (company_id, lower(name));

-- Stored in both directions; written only through set_travel_time().
create table public.travel_times (
  company_id uuid not null,
  from_area uuid not null,
  to_area uuid not null,
  minutes smallint not null check (minutes between 0 and 240),
  primary key (from_area, to_area),
  check (from_area <> to_area),
  foreign key (company_id, from_area) references public.areas (company_id, id) on delete cascade,
  foreign key (company_id, to_area) references public.areas (company_id, id) on delete cascade
);

create table public.skills (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  created_at timestamptz not null default now(),
  unique (company_id, id)
);
create unique index skills_name_uq on public.skills (company_id, lower(name));

-- --------------------------------------------------------------------------
-- Cleaner details (one row per member who does cleaning work)
-- --------------------------------------------------------------------------
create table public.worker_profiles (
  company_id uuid not null,
  user_id uuid not null,
  home_area_id uuid,
  weekly_max_min integer not null default 2400 check (weekly_max_min between 60 and 3600),
  preferred_weekly_min integer check (preferred_weekly_min between 0 and 3600),
  daily_max_min integer not null default 600 check (daily_max_min between 60 and 960),
  employment_start date,
  employment_end date,
  phone text check (char_length(phone) <= 30),
  notes text check (char_length(notes) <= 500),
  updated_at timestamptz not null default now(),
  primary key (company_id, user_id),
  check (employment_end is null or employment_start is null or employment_end >= employment_start),
  foreign key (company_id, user_id) references public.memberships (company_id, user_id) on delete cascade,
  foreign key (company_id, home_area_id) references public.areas (company_id, id) on delete set null (home_area_id)
);

create table public.worker_skills (
  company_id uuid not null,
  user_id uuid not null,
  skill_id uuid not null,
  primary key (company_id, user_id, skill_id),
  foreign key (company_id, user_id) references public.memberships (company_id, user_id) on delete cascade,
  foreign key (company_id, skill_id) references public.skills (company_id, id) on delete cascade
);

-- --------------------------------------------------------------------------
-- Customers and sites
-- --------------------------------------------------------------------------
create type public.customer_kind as enum ('home', 'business');
create type public.notice_channel as enum ('sms', 'email', 'none');

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  kind public.customer_kind not null default 'home',
  contact_name text check (char_length(contact_name) <= 120),
  phone text check (char_length(phone) <= 30),
  email extensions.citext check (email is null or email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  language text not null default 'fi' check (language in ('fi', 'en', 'sv')),
  notice_channel public.notice_channel not null default 'sms',
  notes text check (char_length(notes) <= 1000),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, id)
);
create index customers_company_idx on public.customers (company_id, lower(name));
create trigger customers_touch before update on public.customers for each row execute function private.touch();

create table public.sites (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  customer_id uuid not null,
  name text check (char_length(name) <= 80),
  address text not null check (char_length(btrim(address)) between 1 and 200),
  postal_code text check (char_length(postal_code) <= 10),
  city text check (char_length(city) <= 80),
  area_id uuid,
  default_duration_min integer not null default 120 check (default_duration_min between 15 and 720),
  -- Allowed start window in minutes from midnight (company time), or none.
  window_start_min integer check (window_start_min between 0 and 1439),
  window_end_min integer check (window_end_min between 1 and 1440),
  checklist text check (char_length(checklist) <= 1000),
  notes text check (char_length(notes) <= 1000),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, id),
  check ((window_start_min is null) = (window_end_min is null)),
  check (window_end_min is null or window_end_min > window_start_min),
  foreign key (company_id, customer_id) references public.customers (company_id, id) on delete cascade,
  foreign key (company_id, area_id) references public.areas (company_id, id) on delete set null (area_id)
);
create index sites_customer_idx on public.sites (customer_id);
create trigger sites_touch before update on public.sites for each row execute function private.touch();

create table public.site_skills (
  company_id uuid not null,
  site_id uuid not null,
  skill_id uuid not null,
  primary key (site_id, skill_id),
  foreign key (company_id, site_id) references public.sites (company_id, id) on delete cascade,
  foreign key (company_id, skill_id) references public.skills (company_id, id) on delete cascade
);

-- Cleaners the customer prefers, or has asked not to be sent.
create table public.site_people (
  company_id uuid not null,
  site_id uuid not null,
  user_id uuid not null,
  kind text not null check (kind in ('preferred', 'blocked')),
  primary key (site_id, user_id),
  foreign key (company_id, site_id) references public.sites (company_id, id) on delete cascade,
  foreign key (company_id, user_id) references public.memberships (company_id, user_id) on delete cascade
);

-- Door codes and key instructions: separate so only planners can read them.
-- (Phase 2 shows them to the assigned cleaner around the visit only.)
create table public.site_access (
  site_id uuid primary key,
  company_id uuid not null,
  instructions text not null check (char_length(instructions) <= 1000),
  updated_at timestamptz not null default now(),
  foreign key (company_id, site_id) references public.sites (company_id, id) on delete cascade
);
create trigger site_access_touch before update on public.site_access for each row execute function private.touch();

-- --------------------------------------------------------------------------
-- Activity log for customers and sites
-- --------------------------------------------------------------------------
create function private.log_customer_site() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_domain text := case tg_table_name when 'customers' then 'customer' else 'site' end;
  v_action text;
  v_subject text := to_jsonb(new) ->> case tg_table_name when 'customers' then 'name' else 'address' end;
begin
  if tg_op = 'INSERT' then
    v_action := 'created';
  elsif new.archived_at is not null and old.archived_at is null then
    v_action := 'archived';
  elsif new.archived_at is null and old.archived_at is not null then
    v_action := 'restored';
  else
    v_action := 'updated';
  end if;
  perform private.log(new.company_id, v_domain || '.' || v_action, v_subject);
  return new;
end;
$$;

create trigger customers_log after insert or update on public.customers
  for each row execute function private.log_customer_site();
create trigger sites_log after insert or update on public.sites
  for each row execute function private.log_customer_site();

-- --------------------------------------------------------------------------
-- Row-level security
-- --------------------------------------------------------------------------
alter table public.areas enable row level security;
alter table public.travel_times enable row level security;
alter table public.skills enable row level security;
alter table public.worker_profiles enable row level security;
alter table public.worker_skills enable row level security;
alter table public.customers enable row level security;
alter table public.sites enable row level security;
alter table public.site_skills enable row level security;
alter table public.site_people enable row level security;
alter table public.site_access enable row level security;

revoke all on public.areas, public.travel_times, public.skills, public.worker_profiles, public.worker_skills,
  public.customers, public.sites, public.site_skills, public.site_people, public.site_access from anon, authenticated;

grant select on public.areas, public.travel_times, public.skills, public.worker_profiles, public.worker_skills,
  public.customers, public.sites, public.site_skills, public.site_people, public.site_access to authenticated;
grant insert, update, delete on public.areas, public.skills to authenticated;
grant insert, update on public.customers, public.sites, public.site_access to authenticated;
grant insert, delete on public.site_skills, public.site_people to authenticated;

-- Settings: every member may read them (cleaners see area and skill names);
-- only owners and admins change them.
create policy "members read areas" on public.areas for select to authenticated using (private.is_member(company_id));
create policy "admins add areas" on public.areas for insert to authenticated with check (private.can_admin(company_id));
create policy "admins rename areas" on public.areas for update to authenticated
  using (private.can_admin(company_id)) with check (private.can_admin(company_id));
create policy "admins delete areas" on public.areas for delete to authenticated using (private.can_admin(company_id));

create policy "members read travel times" on public.travel_times for select to authenticated using (private.is_member(company_id));

create policy "members read skills" on public.skills for select to authenticated using (private.is_member(company_id));
create policy "admins add skills" on public.skills for insert to authenticated with check (private.can_admin(company_id));
create policy "admins rename skills" on public.skills for update to authenticated
  using (private.can_admin(company_id)) with check (private.can_admin(company_id));
create policy "admins delete skills" on public.skills for delete to authenticated using (private.can_admin(company_id));

-- Cleaner details: the office and the person themselves.
create policy "office and self read worker details" on public.worker_profiles for select to authenticated
  using (private.is_office(company_id) or user_id = (select auth.uid()));
create policy "office and self read worker skills" on public.worker_skills for select to authenticated
  using (private.is_office(company_id) or user_id = (select auth.uid()));

-- Customers and sites: the office reads, planners edit. (Cleaners get their
-- own visits' sites in Phase 2, through the visits.)
create policy "office reads customers" on public.customers for select to authenticated using (private.is_office(company_id));
create policy "planners add customers" on public.customers for insert to authenticated with check (private.can_plan(company_id));
create policy "planners edit customers" on public.customers for update to authenticated
  using (private.can_plan(company_id)) with check (private.can_plan(company_id));

create policy "office reads sites" on public.sites for select to authenticated using (private.is_office(company_id));
create policy "planners add sites" on public.sites for insert to authenticated with check (private.can_plan(company_id));
create policy "planners edit sites" on public.sites for update to authenticated
  using (private.can_plan(company_id)) with check (private.can_plan(company_id));

create policy "office reads site skills" on public.site_skills for select to authenticated using (private.is_office(company_id));
create policy "planners add site skills" on public.site_skills for insert to authenticated with check (private.can_plan(company_id));
create policy "planners remove site skills" on public.site_skills for delete to authenticated using (private.can_plan(company_id));

create policy "office reads site people" on public.site_people for select to authenticated using (private.is_office(company_id));
create policy "planners add site people" on public.site_people for insert to authenticated with check (private.can_plan(company_id));
create policy "planners remove site people" on public.site_people for delete to authenticated using (private.can_plan(company_id));

create policy "planners read access notes" on public.site_access for select to authenticated using (private.can_plan(company_id));
create policy "planners add access notes" on public.site_access for insert to authenticated with check (private.can_plan(company_id));
create policy "planners edit access notes" on public.site_access for update to authenticated
  using (private.can_plan(company_id)) with check (private.can_plan(company_id));

-- --------------------------------------------------------------------------
-- Actions
-- --------------------------------------------------------------------------

-- Sets (or with null, clears) the travel time between two areas, both ways.
create function public.set_travel_time(p_company uuid, p_from uuid, p_to uuid, p_minutes integer) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.can_admin(p_company) then perform private.fail('not_allowed'); end if;
  if p_from = p_to then perform private.fail('invalid_input'); end if;
  if (select count(*) from public.areas where company_id = p_company and id in (p_from, p_to)) <> 2 then
    perform private.fail('not_found');
  end if;
  if p_minutes is null then
    delete from public.travel_times where (from_area, to_area) in ((p_from, p_to), (p_to, p_from));
    return;
  end if;
  if p_minutes < 0 or p_minutes > 240 then perform private.fail('invalid_input'); end if;
  insert into public.travel_times (company_id, from_area, to_area, minutes)
  values (p_company, p_from, p_to, p_minutes), (p_company, p_to, p_from, p_minutes)
  on conflict (from_area, to_area) do update set minutes = excluded.minutes;
end;
$$;

-- Saves a cleaner's working details and skills in one go.
create function public.set_worker_profile(
  p_company uuid,
  p_user uuid,
  p_home_area uuid,
  p_skill_ids uuid[],
  p_weekly_max_min integer,
  p_preferred_weekly_min integer,
  p_daily_max_min integer,
  p_employment_start date,
  p_employment_end date,
  p_phone text,
  p_notes text
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.can_admin(p_company) then perform private.fail('not_allowed'); end if;
  if not exists (select 1 from public.memberships where company_id = p_company and user_id = p_user) then
    perform private.fail('not_found');
  end if;
  if p_employment_start is not null and p_employment_end is not null and p_employment_end < p_employment_start then
    perform private.fail('invalid_input');
  end if;

  insert into public.worker_profiles as w (
    company_id, user_id, home_area_id, weekly_max_min, preferred_weekly_min, daily_max_min,
    employment_start, employment_end, phone, notes
  ) values (
    p_company, p_user, p_home_area, p_weekly_max_min, p_preferred_weekly_min, p_daily_max_min,
    p_employment_start, p_employment_end, nullif(btrim(p_phone), ''), nullif(btrim(p_notes), '')
  )
  on conflict (company_id, user_id) do update set
    home_area_id = excluded.home_area_id,
    weekly_max_min = excluded.weekly_max_min,
    preferred_weekly_min = excluded.preferred_weekly_min,
    daily_max_min = excluded.daily_max_min,
    employment_start = excluded.employment_start,
    employment_end = excluded.employment_end,
    phone = excluded.phone,
    notes = excluded.notes,
    updated_at = now();

  delete from public.worker_skills where company_id = p_company and user_id = p_user;
  insert into public.worker_skills (company_id, user_id, skill_id)
  select p_company, p_user, s from unnest(coalesce(p_skill_ids, '{}')) s group by s;

  perform private.log(p_company, 'worker.updated', (select display_name from public.profiles where id = p_user));
end;
$$;

revoke all on function public.set_travel_time(uuid, uuid, uuid, integer),
  public.set_worker_profile(uuid, uuid, uuid, uuid[], integer, integer, integer, date, date, text, text) from public, anon;
grant execute on function public.set_travel_time(uuid, uuid, uuid, integer),
  public.set_worker_profile(uuid, uuid, uuid, uuid[], integer, integer, integer, date, date, text, text) to authenticated;
