-- Server-side actions for Vuorokone.
--
-- These mirror the pure actions in src/lib/logic.ts. The browser runs the
-- same rules first (for instant feedback and explanations); the server runs
-- them again inside a transaction so a stale or tampered client can't break
-- them. Errors are raised with the same codes as ActionError in logic.ts.
--
-- Message drafts are written by the client (they are translated text) and
-- only stored here; nothing is ever sent.

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create or replace function private.fail(code text, detail jsonb default null)
returns void
language plpgsql
set search_path = ''
as $$
begin
  raise exception using errcode = 'P0001', message = code, detail = coalesce(detail::text, '');
end;
$$;

create or replace function private.require_staff()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_staff() then
    perform private.fail('FORBIDDEN');
  end if;
end;
$$;

create or replace function private.travel(p_from text, p_to text)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select minutes from public.travel_times where from_district = p_from and to_district = p_to
$$;

create or replace function private.fmt(p_min int)
returns text
language sql
immutable
set search_path = ''
as $$
  select lpad(((p_min / 60) % 24)::text, 2, '0') || ':' || lpad((p_min % 60)::text, 2, '0')
$$;

create or replace function private.now_min()
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select now_min from public.demo_meta
$$;

create or replace function private.add_log(p_type text, p_visit text, p_cleaner text, p_text text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.activity_log (at_min, type, visit_id, cleaner_id, text)
  values (private.now_min(), p_type, p_visit, p_cleaner, nullif(btrim(coalesce(p_text, '')), ''))
$$;

-- ---------------------------------------------------------------------------
-- Rules (same five as checkRules in logic.ts)
-- ---------------------------------------------------------------------------

-- Returns the violated rule codes for giving a visit (optionally at another
-- start time) to a cleaner. Hard: ABSENT, SKILL, OVERLAP. Soft: WEEKLY_LIMIT,
-- DAILY_REST (allowed with a written reason).
create or replace function private.rule_violations(p_visit_id text, p_cleaner_id text, p_start_min int default null)
returns text[]
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v public.visits;
  c public.cleaners;
  v_start int;
  v_end int;
  other_min int;
  first_start int;
  result text[] := '{}';
begin
  select * into v from public.visits where id = p_visit_id;
  select * into c from public.cleaners where id = p_cleaner_id;
  if v.id is null or c.id is null then
    perform private.fail('NOT_FOUND', jsonb_build_object('id', coalesce(v.id, p_visit_id)));
  end if;

  v_start := coalesce(p_start_min, v.start_min);
  v_end := v_start + v.duration_min;

  if exists (select 1 from public.absences a where a.cleaner_id = c.id) then
    result := result || 'ABSENT'::text;
  end if;

  if not (v.required_skills <@ c.skills) then
    result := result || 'SKILL'::text;
  end if;

  -- Overlap including travel: whichever visit starts first must end, plus
  -- the travel time to the other district, before the second one starts.
  if exists (
    select 1
    from public.visits o
    where o.cleaner_id = c.id
      and o.id <> v.id
      and case
        when o.start_min <= v_start
          then o.start_min + o.duration_min + private.travel(o.district, v.district) > v_start
        else v_end + private.travel(v.district, o.district) > o.start_min
      end
  ) then
    result := result || 'OVERLAP'::text;
  end if;

  select coalesce(sum(o.duration_min), 0), min(o.start_min)
    into other_min, first_start
  from public.visits o
  where o.cleaner_id = c.id and o.id <> v.id;

  if c.weekly_max_min - c.worked_this_week_min - other_min - v.duration_min < 0 then
    result := result || 'WEEKLY_LIMIT'::text;
  end if;

  if least(v_start, coalesce(first_start, v_start)) - c.prev_shift_end_min < 11 * 60 then
    result := result || 'DAILY_REST'::text;
  end if;

  return result;
end;
$$;

-- ---------------------------------------------------------------------------
-- Undo history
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
    'outbox', (select coalesce(jsonb_agg(to_jsonb(o) order by o.id), '[]') from public.outbox o)
  )
$$;

create or replace function private.push_snapshot()
returns void
language sql
security definer
set search_path = ''
as $$
  insert into private.snapshots (state) values (private.capture_state());
  -- keep the newest 50, like MAX_UNDO in src/lib/store.ts
  delete from private.snapshots where id not in (select id from private.snapshots order by id desc limit 50);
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
end;
$$;

-- ---------------------------------------------------------------------------
-- Public actions (callable as RPC by signed-in users)
-- ---------------------------------------------------------------------------

-- Staff may report anyone; a cleaner may only report themselves.
create or replace function public.report_sick(p_cleaner_id text, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v record;
  now_min int := private.now_min();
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
    continue when v.start_min + v.duration_min <= now_min; -- already done
    if v.start_min < now_min then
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

create or replace function public.assign_visit(
  p_visit_id text,
  p_cleaner_id text,
  p_sms_body text,
  p_override_reason text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.visits;
  violations text[];
  reason text := btrim(coalesce(p_override_reason, ''));
  is_override boolean;
begin
  perform private.require_staff();

  -- Lock the visit and the cleaner so two dispatchers can't race.
  select * into v from public.visits where id = p_visit_id for update;
  if v.id is null then
    perform private.fail('NOT_FOUND', jsonb_build_object('id', p_visit_id));
  end if;
  perform 1 from public.cleaners where id = p_cleaner_id for update;
  if not found then
    perform private.fail('NOT_FOUND', jsonb_build_object('id', p_cleaner_id));
  end if;

  if v.status not in ('uncovered', 'escalated') then
    perform private.fail('NOT_ASSIGNABLE', jsonb_build_object('status', v.status));
  end if;

  violations := private.rule_violations(p_visit_id, p_cleaner_id);
  if violations && array['ABSENT', 'SKILL', 'OVERLAP'] then
    perform private.fail('RULE_BLOCKED', to_jsonb(violations));
  end if;
  is_override := cardinality(violations) > 0;
  if is_override and char_length(reason) < 5 then
    perform private.fail('OVERRIDE_REASON_REQUIRED', to_jsonb(violations));
  end if;

  perform private.push_snapshot();

  update public.visits set
    cleaner_id = p_cleaner_id,
    status = case when is_override then 'warning' else 'covered' end,
    override_reason = case when is_override then reason else null end
  where id = p_visit_id;

  perform private.add_log(
    case when is_override then 'assign_override' else 'assign' end,
    p_visit_id, p_cleaner_id, case when is_override then reason else null end
  );

  insert into public.outbox (kind, visit_id, recipient_name, phone, body, at_min)
  select 'sms', p_visit_id, c.name, cc.phone, p_sms_body, private.now_min()
  from public.cleaners c join public.cleaner_contacts cc on cc.cleaner_id = c.id
  where c.id = p_cleaner_id;
end;
$$;

create or replace function public.shift_visit(p_visit_id text, p_start_min int, p_customer_body text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.visits;
  meta public.demo_meta;
begin
  perform private.require_staff();
  select * into v from public.visits where id = p_visit_id for update;
  if v.id is null then
    perform private.fail('NOT_FOUND', jsonb_build_object('id', p_visit_id));
  end if;
  if v.status not in ('uncovered', 'escalated') then
    perform private.fail('NOT_ASSIGNABLE', jsonb_build_object('status', v.status));
  end if;
  select * into meta from public.demo_meta;
  if p_start_min < meta.now_min then
    perform private.fail('IN_THE_PAST');
  end if;
  if p_start_min < meta.workday_start_min or p_start_min + v.duration_min > meta.workday_end_min then
    perform private.fail('OUTSIDE_WORKDAY');
  end if;

  perform private.push_snapshot();
  update public.visits set start_min = p_start_min where id = p_visit_id;
  perform private.add_log('shift', p_visit_id, null, private.fmt(v.start_min) || ' → ' || private.fmt(p_start_min));
  insert into public.outbox (kind, visit_id, recipient_name, phone, body, at_min)
  select 'customer', p_visit_id, k.name, kc.phone, p_customer_body, meta.now_min
  from public.customers k join public.customer_contacts kc on kc.customer_id = k.id
  where k.id = v.customer_id;
end;
$$;

create or replace function public.move_visit_to_another_day(p_visit_id text, p_customer_body text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.visits;
begin
  perform private.require_staff();
  select * into v from public.visits where id = p_visit_id for update;
  if v.id is null then
    perform private.fail('NOT_FOUND', jsonb_build_object('id', p_visit_id));
  end if;
  if v.status not in ('uncovered', 'escalated') then
    perform private.fail('NOT_ASSIGNABLE', jsonb_build_object('status', v.status));
  end if;

  perform private.push_snapshot();
  update public.visits set status = 'moved', cleaner_id = null where id = p_visit_id;
  perform private.add_log('move_day', p_visit_id, null, null);
  insert into public.outbox (kind, visit_id, recipient_name, phone, body, at_min)
  select 'customer', p_visit_id, k.name, kc.phone, p_customer_body, private.now_min()
  from public.customers k join public.customer_contacts kc on kc.customer_id = k.id
  where k.id = v.customer_id;
end;
$$;

create or replace function public.escalate_visit(p_visit_id text, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.visits;
begin
  perform private.require_staff();
  select * into v from public.visits where id = p_visit_id for update;
  if v.id is null then
    perform private.fail('NOT_FOUND', jsonb_build_object('id', p_visit_id));
  end if;
  if v.status <> 'uncovered' then
    perform private.fail('NOT_ASSIGNABLE', jsonb_build_object('status', v.status));
  end if;

  perform private.push_snapshot();
  update public.visits set status = 'escalated', note = coalesce(nullif(btrim(coalesce(p_note, '')), ''), note)
  where id = p_visit_id;
  perform private.add_log('escalate', p_visit_id, null, p_note);
end;
$$;

-- Reverts the last action (shared by all staff, like a shared whiteboard).
create or replace function public.undo_last()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  snap private.snapshots;
begin
  perform private.require_staff();
  select * into snap from private.snapshots order by id desc limit 1 for update;
  if snap.id is null then
    return false;
  end if;
  perform private.restore_state(snap.state);
  delete from private.snapshots where id = snap.id;
  return true;
end;
$$;

create or replace function public.can_undo()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_staff() and exists (select 1 from private.snapshots)
$$;

create or replace function private.reset_to_seed()
returns void
language sql
security definer
set search_path = ''
as $$
  select private.restore_state((select state from private.seed_state));
  delete from private.snapshots where true;
$$;

create or replace function public.reset_demo()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_staff();
  perform private.reset_to_seed();
end;
$$;

-- Only the public actions are callable; everything in private stays internal.
revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.app_role(), private.app_cleaner_id(), private.is_staff() to authenticated;

revoke all on function
  public.report_sick(text, text),
  public.assign_visit(text, text, text, text),
  public.shift_visit(text, int, text),
  public.move_visit_to_another_day(text, text),
  public.escalate_visit(text, text),
  public.undo_last(),
  public.can_undo(),
  public.reset_demo()
from public, anon;

grant execute on function
  public.report_sick(text, text),
  public.assign_visit(text, text, text, text),
  public.shift_visit(text, int, text),
  public.move_visit_to_another_day(text, text),
  public.escalate_visit(text, text),
  public.undo_last(),
  public.can_undo(),
  public.reset_demo()
to authenticated;
