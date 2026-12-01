-- Step 9: cleaner check-in / check-out and live updates.
--
-- Check-ins:
--   * A cleaner checks in to one of her own visits when she arrives and
--     checks out when she leaves. Only through check_in() / check_out().
--   * A visit with an open check-in is "in progress": a sick report no longer
--     frees it for reassignment, it is flagged for the supervisor instead.
--     A checked-out visit is done and is left alone.
--   * Check-ins are part of the shared undo history, like every other action.
--
-- Live updates:
--   * Every change to the day state bumps one counter row (sync_state), once
--     per transaction. Open screens subscribe to that row over Supabase
--     Realtime and reload what they may read.
--   * Why a counter and not the tables themselves: Realtime filters row
--     events through RLS, so a cleaner would never hear that a visit was
--     taken AWAY from her (the new row is no longer hers). The counter says
--     only "something changed"; the reload then goes through RLS as usual.

-- ---------------------------------------------------------------------------
-- Check-ins
-- ---------------------------------------------------------------------------

create table public.check_ins (
  visit_id text primary key references public.visits (id),
  cleaner_id text not null references public.cleaners (id),
  in_at timestamptz not null default now(),
  out_at timestamptz,
  constraint out_after_in check (out_at is null or out_at >= in_at)
);

-- At most one visit in progress per cleaner, even if the function is bypassed.
create unique index check_ins_one_open_per_cleaner on public.check_ins (cleaner_id) where out_at is null;

alter table public.check_ins enable row level security;
revoke all on public.check_ins from anon;
revoke insert, update, delete, truncate on public.check_ins from authenticated;
grant select on public.check_ins to authenticated;
create policy "staff or own" on public.check_ins for select to authenticated
  using (private.is_staff() or cleaner_id = private.app_cleaner_id());

alter table public.activity_log drop constraint activity_log_type_check;
alter table public.activity_log add constraint activity_log_type_check check (type in (
  'sick', 'sick_duplicate', 'assign', 'assign_override', 'shift', 'move_day', 'escalate', 'started_flagged',
  'check_in', 'check_out'
));

-- ---------------------------------------------------------------------------
-- Undo history and reset now include check-ins
-- ---------------------------------------------------------------------------

create or replace function private.capture_state()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'visits', (select coalesce(jsonb_agg(to_jsonb(v) order by v.id), '[]') from public.visits v),
    'absences', (select coalesce(jsonb_agg(to_jsonb(a) order by a.cleaner_id), '[]') from public.absences a),
    'activity_log', (select coalesce(jsonb_agg(to_jsonb(l) order by l.id), '[]') from public.activity_log l),
    'outbox', (select coalesce(jsonb_agg(to_jsonb(o) order by o.id), '[]') from public.outbox o),
    'check_ins', (select coalesce(jsonb_agg(to_jsonb(c) order by c.visit_id), '[]') from public.check_ins c)
  )
$$;

create or replace function private.restore_state(p_state jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Explicit "where true": Supabase's safeupdate guard rejects unfiltered
  -- DELETE/UPDATE coming through the API.
  delete from public.check_ins where true;
  delete from public.outbox where true;
  delete from public.activity_log where true;
  delete from public.absences where true;

  -- Free every slot first so restoring row by row can't hit the
  -- no_double_booking constraint halfway through.
  update public.visits set cleaner_id = null, status = 'uncovered' where true;

  update public.visits v set
    start_min = s.start_min,
    cleaner_id = s.cleaner_id,
    status = s.status,
    original_cleaner_id = s.original_cleaner_id,
    override_reason = s.override_reason,
    note = s.note
  from jsonb_populate_recordset(null::public.visits, p_state -> 'visits') s
  where v.id = s.id;

  insert into public.absences
  select * from jsonb_populate_recordset(null::public.absences, p_state -> 'absences');

  insert into public.activity_log overriding system value
  select * from jsonb_populate_recordset(null::public.activity_log, p_state -> 'activity_log');

  insert into public.outbox overriding system value
  select * from jsonb_populate_recordset(null::public.outbox, p_state -> 'outbox');

  -- Snapshots taken before this migration have no check_ins key.
  insert into public.check_ins
  select * from jsonb_populate_recordset(null::public.check_ins, coalesce(p_state -> 'check_ins', '[]'));
end;
$$;

update private.seed_state set state = state || jsonb_build_object('check_ins', '[]'::jsonb);

-- ---------------------------------------------------------------------------
-- Sick report: in-progress and finished visits (same as reportSick in logic.ts)
-- ---------------------------------------------------------------------------

create or replace function public.report_sick(p_cleaner_id text, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v record;
  now_min int := private.now_min();
  in_progress boolean;
  finished boolean;
begin
  if not (private.is_staff() or p_cleaner_id = private.app_cleaner_id()) then
    perform private.fail('FORBIDDEN');
  end if;
  if not exists (select 1 from public.cleaners where id = p_cleaner_id) then
    perform private.fail('NOT_FOUND', jsonb_build_object('id', p_cleaner_id));
  end if;

  -- Serialise actions on this cleaner.
  perform 1 from public.cleaners where id = p_cleaner_id for update;
  perform private.push_snapshot();

  if exists (select 1 from public.absences where cleaner_id = p_cleaner_id) then
    perform private.add_log('sick_duplicate', null, p_cleaner_id, null);
    return;
  end if;

  insert into public.absences (cleaner_id, reason, at_min)
  values (p_cleaner_id, nullif(btrim(coalesce(p_reason, '')), ''), now_min);
  perform private.add_log('sick', null, p_cleaner_id, p_reason);

  for v in select * from public.visits where cleaner_id = p_cleaner_id order by start_min loop
    finished := exists (select 1 from public.check_ins c where c.visit_id = v.id and c.out_at is not null);
    in_progress := exists (select 1 from public.check_ins c where c.visit_id = v.id and c.out_at is null);

    continue when finished;
    continue when not in_progress and v.start_min + v.duration_min <= now_min; -- already done
    if in_progress or v.start_min < now_min then
      update public.visits set status = 'warning', note = 'started' where id = v.id;
      perform private.add_log('started_flagged', v.id, p_cleaner_id, null);
    else
      update public.visits set
        original_cleaner_id = coalesce(original_cleaner_id, p_cleaner_id),
        cleaner_id = null,
        status = 'uncovered',
        override_reason = null
      where id = v.id;
    end if;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Check-in / check-out (cleaners only, own visits only)
-- ---------------------------------------------------------------------------

create or replace function public.check_in(p_visit_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me text := private.app_cleaner_id();
  v public.visits;
begin
  if me is null then
    perform private.fail('FORBIDDEN');
  end if;
  -- Serialise this cleaner's actions (two taps at once can't open two visits).
  perform 1 from public.cleaners where id = me for update;

  select * into v from public.visits where id = p_visit_id for update;
  -- Someone else's visit looks the same as a missing one: nothing leaks.
  if v.id is null or v.cleaner_id is distinct from me then
    perform private.fail('NOT_FOUND', jsonb_build_object('id', p_visit_id));
  end if;
  if exists (select 1 from public.absences where cleaner_id = me) then
    perform private.fail('ABSENT_TODAY');
  end if;
  if v.status not in ('planned', 'covered', 'warning') then
    perform private.fail('NOT_ASSIGNABLE', jsonb_build_object('status', v.status));
  end if;
  if exists (select 1 from public.check_ins where visit_id = p_visit_id) then
    perform private.fail('ALREADY_CHECKED_IN');
  end if;
  if exists (select 1 from public.check_ins where cleaner_id = me and out_at is null) then
    perform private.fail('OTHER_VISIT_OPEN');
  end if;

  perform private.push_snapshot();
  insert into public.check_ins (visit_id, cleaner_id) values (p_visit_id, me);
  perform private.add_log('check_in', p_visit_id, me, null);
end;
$$;

create or replace function public.check_out(p_visit_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me text := private.app_cleaner_id();
  c public.check_ins;
begin
  if me is null then
    perform private.fail('FORBIDDEN');
  end if;
  select * into c from public.check_ins where visit_id = p_visit_id and cleaner_id = me for update;
  if c.visit_id is null or c.out_at is not null then
    perform private.fail('NOT_CHECKED_IN');
  end if;

  perform private.push_snapshot();
  update public.check_ins set out_at = now() where visit_id = p_visit_id;
  perform private.add_log('check_out', p_visit_id, me, null);
end;
$$;

revoke all on function public.check_in(text), public.check_out(text) from public, anon;
grant execute on function public.check_in(text), public.check_out(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Live updates: one counter, bumped once per changing transaction
-- ---------------------------------------------------------------------------

create table public.sync_state (
  id boolean primary key default true check (id), -- single row
  version bigint not null default 0,
  changed_at timestamptz not null default now()
);
insert into public.sync_state default values;

alter table public.sync_state enable row level security;
revoke all on public.sync_state from anon;
revoke insert, update, delete, truncate on public.sync_state from authenticated;
grant select on public.sync_state to authenticated;
create policy "signed in can read" on public.sync_state for select to authenticated using (true);

create or replace function private.bump_sync()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- One bump per transaction, so an action that touches four tables (or a
  -- reset that rewrites them all) sends one event, not dozens.
  if current_setting('vuorokone.synced_tx', true) is distinct from txid_current()::text then
    perform set_config('vuorokone.synced_tx', txid_current()::text, true);
    update public.sync_state set version = version + 1, changed_at = now() where id;
  end if;
  return null;
end;
$$;
revoke all on function private.bump_sync() from public, anon, authenticated;

create trigger sync_bump after insert or update or delete on public.visits
  for each statement execute function private.bump_sync();
create trigger sync_bump after insert or update or delete on public.absences
  for each statement execute function private.bump_sync();
create trigger sync_bump after insert or update or delete on public.activity_log
  for each statement execute function private.bump_sync();
create trigger sync_bump after insert or update or delete on public.outbox
  for each statement execute function private.bump_sync();
create trigger sync_bump after insert or update or delete on public.check_ins
  for each statement execute function private.bump_sync();

alter publication supabase_realtime add table public.sync_state;
