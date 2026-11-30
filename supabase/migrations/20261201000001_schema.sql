-- Vuorokone schema.
--
-- One fictional demo company, one fixed demo day. Times of day are minutes
-- from midnight (07:45 = 465), the same as src/lib/types.ts.
--
-- Security model:
--   * Every table has Row Level Security on.
--   * Signed-in users may only READ, and only what their role allows.
--   * Nothing is written directly: every change goes through a SECURITY
--     DEFINER function in 0002 that checks the role and the scheduling rules.
--   * Phone numbers live in separate *_contacts tables that cleaners can't read.

create extension if not exists btree_gist with schema extensions;

-- Internal helpers live in their own schema, which is not exposed over the API.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Reference data
-- ---------------------------------------------------------------------------

create table public.demo_meta (
  id boolean primary key default true check (id), -- single row
  demo_date date not null,
  now_min int not null check (now_min between 0 and 1439),
  workday_start_min int not null,
  workday_end_min int not null
);

create table public.districts (
  id text primary key,
  name text not null
);

create table public.travel_times (
  from_district text not null references public.districts (id),
  to_district text not null references public.districts (id),
  minutes int not null check (minutes > 0),
  primary key (from_district, to_district)
);

create table public.cleaners (
  id text primary key,
  name text not null,
  skills text[] not null,
  home_district text not null references public.districts (id),
  weekly_max_min int not null check (weekly_max_min > 0),
  worked_this_week_min int not null check (worked_this_week_min >= 0),
  prev_shift_end_min int not null,
  known_customer_ids text[] not null default '{}'
);

create table public.cleaner_contacts (
  cleaner_id text primary key references public.cleaners (id) on delete cascade,
  phone text not null
);

create table public.customers (
  id text primary key,
  name text not null,
  district text not null references public.districts (id),
  address_hint text not null,
  preferred_cleaner_id text references public.cleaners (id)
);

create table public.customer_contacts (
  customer_id text primary key references public.customers (id) on delete cascade,
  phone text not null
);

-- ---------------------------------------------------------------------------
-- Day state (changed only through the functions in 0002)
-- ---------------------------------------------------------------------------

create table public.visits (
  id text primary key,
  customer_id text not null references public.customers (id),
  district text not null references public.districts (id),
  start_min int not null check (start_min >= 0),
  duration_min int not null check (duration_min > 0),
  required_skills text[] not null,
  cleaner_id text references public.cleaners (id),
  status text not null check (status in ('planned', 'covered', 'uncovered', 'warning', 'moved', 'escalated')),
  original_cleaner_id text references public.cleaners (id),
  override_reason text check (override_reason is null or char_length(override_reason) between 5 and 300),
  note text check (note is null or char_length(note) <= 300),

  -- A visit without a cleaner can't be planned or covered.
  constraint visit_has_cleaner check (cleaner_id is not null or status in ('uncovered', 'moved', 'escalated')),

  -- The database itself refuses double booking, even if every check above
  -- it were bypassed. (Travel time between visits is checked in 0002.)
  constraint no_double_booking exclude using gist (
    cleaner_id with =,
    int4range(start_min, start_min + duration_min) with &&
  ) where (cleaner_id is not null)
);

create index visits_cleaner_idx on public.visits (cleaner_id);

create table public.absences (
  cleaner_id text primary key references public.cleaners (id),
  reason text check (reason is null or char_length(reason) <= 200),
  at_min int not null
);

create table public.activity_log (
  id bigint generated always as identity primary key,
  at_min int not null,
  type text not null check (type in (
    'sick', 'sick_duplicate', 'assign', 'assign_override', 'shift', 'move_day', 'escalate', 'started_flagged'
  )),
  visit_id text references public.visits (id),
  cleaner_id text references public.cleaners (id),
  text text check (text is null or char_length(text) <= 300),
  actor uuid default auth.uid(),
  created_at timestamptz not null default now()
);

-- Messages are drafts only. Nothing in this project sends anything.
create table public.outbox (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('sms', 'customer')),
  visit_id text not null references public.visits (id),
  recipient_name text not null,
  phone text not null,
  body text not null check (char_length(body) between 1 and 600),
  at_min int not null,
  status text not null default 'demo' check (status = 'demo'),
  created_at timestamptz not null default now()
);

-- Undo history: the mutable day state before each action (newest = highest id).
create table private.snapshots (
  id bigint generated always as identity primary key,
  state jsonb not null,
  created_at timestamptz not null default now()
);

-- The pristine demo day, used by reset_demo() and the nightly reset.
create table private.seed_state (
  id boolean primary key default true check (id),
  state jsonb not null
);

-- ---------------------------------------------------------------------------
-- Users and roles
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null check (role in ('dispatcher', 'cleaner', 'supervisor')),
  cleaner_id text references public.cleaners (id),
  display_name text not null,
  constraint cleaner_profile_has_cleaner check ((role = 'cleaner') = (cleaner_id is not null))
);

create or replace function private.app_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select role from public.profiles where id = auth.uid()
$$;

create or replace function private.app_cleaner_id()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select cleaner_id from public.profiles where id = auth.uid()
$$;

create or replace function private.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(private.app_role() in ('dispatcher', 'supervisor'), false)
$$;

grant usage on schema private to authenticated;
grant execute on function private.app_role(), private.app_cleaner_id(), private.is_staff() to authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security: read-only, by role
-- ---------------------------------------------------------------------------

alter table public.demo_meta enable row level security;
alter table public.districts enable row level security;
alter table public.travel_times enable row level security;
alter table public.cleaners enable row level security;
alter table public.cleaner_contacts enable row level security;
alter table public.customers enable row level security;
alter table public.customer_contacts enable row level security;
alter table public.visits enable row level security;
alter table public.absences enable row level security;
alter table public.activity_log enable row level security;
alter table public.outbox enable row level security;
alter table public.profiles enable row level security;

-- Anonymous visitors see nothing; signed-in users only read.
revoke all on all tables in schema public from anon;
revoke insert, update, delete, truncate on all tables in schema public from authenticated;
grant select on all tables in schema public to authenticated;

-- Shared reference data: every signed-in user.
create policy "signed in can read" on public.demo_meta for select to authenticated using (true);
create policy "signed in can read" on public.districts for select to authenticated using (true);
create policy "signed in can read" on public.travel_times for select to authenticated using (true);

-- Cleaner names and skills: staff see all; a cleaner sees only themselves.
create policy "staff or self" on public.cleaners for select to authenticated
  using (private.is_staff() or id = private.app_cleaner_id());

-- Phone numbers: staff only.
create policy "staff only" on public.cleaner_contacts for select to authenticated using (private.is_staff());
create policy "staff only" on public.customer_contacts for select to authenticated using (private.is_staff());

-- Visits: staff see all; a cleaner sees only their own.
create policy "staff or own" on public.visits for select to authenticated
  using (private.is_staff() or cleaner_id = private.app_cleaner_id());

-- Customers: staff see all; a cleaner sees only customers of their own visits.
create policy "staff or own customers" on public.customers for select to authenticated
  using (
    private.is_staff()
    or exists (
      select 1 from public.visits v
      where v.customer_id = customers.id and v.cleaner_id = private.app_cleaner_id()
    )
  );

-- Absences, log and outbox: staff; a cleaner sees their own absence only.
create policy "staff or self" on public.absences for select to authenticated
  using (private.is_staff() or cleaner_id = private.app_cleaner_id());
create policy "staff only" on public.activity_log for select to authenticated using (private.is_staff());
create policy "staff only" on public.outbox for select to authenticated using (private.is_staff());

-- Profiles: everyone reads their own (to know their role).
create policy "own profile" on public.profiles for select to authenticated using (id = auth.uid());
