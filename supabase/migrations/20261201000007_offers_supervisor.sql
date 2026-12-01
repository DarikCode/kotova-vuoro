-- Step 10: offers to the best candidates, and the supervisor's decisions.
--
-- Offers:
--   * The dispatcher offers an uncovered visit to 1-3 eligible cleaners
--     (create_offers). The visit stays "uncovered" while they decide.
--   * The first cleaner to accept gets it (accept_offer). The visit row is
--     locked while accepting, and at most one offer per visit can ever be
--     "accepted" (unique index), so two simultaneous taps can't both win.
--     Everyone else's offer becomes "filled" ("Vuoro on jo täytetty").
--   * Offers expire 15 minutes after they are sent (real time, not the
--     frozen demo clock). Screens call expire_offers() when the countdown
--     ends; a pg_cron job does it every minute as a backstop.
--   * If the dispatcher handles the visit some other way (assigns, shifts,
--     moves or escalates it), open offers close automatically (trigger).
--
-- Supervisor:
--   * Override queue: approve (visit stays with the cleaner) or reject
--     (visit is uncovered again). Only the supervisor role may do this.
--   * Escalations: an outside substitute does it, or it is cancelled with a
--     customer message. (Shifting the time uses shift_visit + assign_visit.)

-- ---------------------------------------------------------------------------
-- Visits: two new outcomes, and who approved an override
-- ---------------------------------------------------------------------------

alter table public.visits drop constraint visits_status_check;
alter table public.visits add constraint visits_status_check check (status in (
  'planned', 'covered', 'uncovered', 'warning', 'moved', 'escalated', 'external', 'cancelled'
));
alter table public.visits drop constraint visit_has_cleaner;
alter table public.visits add constraint visit_has_cleaner
  check (cleaner_id is not null or status in ('uncovered', 'moved', 'escalated', 'external', 'cancelled'));
alter table public.visits add column override_approved_by uuid;

alter table public.activity_log drop constraint activity_log_type_check;
alter table public.activity_log add constraint activity_log_type_check check (type in (
  'sick', 'sick_duplicate', 'assign', 'assign_override', 'shift', 'move_day', 'escalate', 'started_flagged',
  'check_in', 'check_out',
  'offer', 'offer_accepted', 'offer_declined', 'offer_expired', 'offers_withdrawn',
  'override_approved', 'override_rejected', 'external', 'cancelled'
));

-- ---------------------------------------------------------------------------
-- Offers
-- ---------------------------------------------------------------------------

create table public.offers (
  id bigint generated always as identity primary key,
  visit_id text not null references public.visits (id),
  cleaner_id text not null references public.cleaners (id),
  status text not null default 'open'
    check (status in ('open', 'accepted', 'declined', 'expired', 'filled', 'withdrawn')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

-- Exactly one winner per visit, even if every function check were bypassed.
create unique index offers_one_accepted_per_visit on public.offers (visit_id) where status = 'accepted';
create unique index offers_one_open_per_cleaner_and_visit on public.offers (visit_id, cleaner_id) where status = 'open';

alter table public.offers enable row level security;
revoke all on public.offers from anon;
revoke insert, update, delete, truncate on public.offers from authenticated;
grant select on public.offers to authenticated;
create policy "staff or own" on public.offers for select to authenticated
  using (private.is_staff() or cleaner_id = private.app_cleaner_id());

create trigger sync_bump after insert or update or delete on public.offers
  for each statement execute function private.bump_sync();

-- A cleaner also sees a visit (and its customer) while it is offered to her,
-- so her phone can show what she is being asked to take.
create or replace function private.offered_to_me(p_visit_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.offers o
    where o.visit_id = p_visit_id and o.cleaner_id = private.app_cleaner_id() and o.status = 'open'
  )
$$;
revoke all on function private.offered_to_me(text) from public, anon;
grant execute on function private.offered_to_me(text) to authenticated;

drop policy "staff or own" on public.visits;
create policy "staff, own or offered" on public.visits for select to authenticated
  using (private.is_staff() or cleaner_id = private.app_cleaner_id() or private.offered_to_me(id));

drop policy "staff or own customers" on public.customers;
create policy "staff, own or offered customers" on public.customers for select to authenticated
  using (
    private.is_staff()
    or exists (
      select 1 from public.visits v
      where v.customer_id = customers.id
        and (v.cleaner_id = private.app_cleaner_id() or private.offered_to_me(v.id))
    )
  );

-- When a visit is handled some other way, its open offers close.
create or replace function private.close_offers_on_visit_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status is distinct from old.status
     or new.start_min is distinct from old.start_min
     or new.cleaner_id is distinct from old.cleaner_id then
    update public.offers
    set status = case when new.cleaner_id is not null then 'filled' else 'withdrawn' end
    where visit_id = new.id and status = 'open';
  end if;
  return null;
end;
$$;
revoke all on function private.close_offers_on_visit_change() from public, anon, authenticated;

create trigger close_offers after update on public.visits
  for each row execute function private.close_offers_on_visit_change();

-- Marks offers whose time is up. Writes nothing when nothing is due, so it
-- never wakes the other screens for no reason.
create or replace function private.expire_due_offers()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
begin
  for r in select distinct visit_id from public.offers where status = 'open' and expires_at <= now() loop
    update public.offers set status = 'expired' where visit_id = r.visit_id and status = 'open' and expires_at <= now();
    perform private.add_log('offer_expired', r.visit_id, null, null);
  end loop;
end;
$$;

create or replace function public.expire_offers()
returns void
language sql
security definer
set search_path = ''
as $$
  select private.expire_due_offers()
$$;

select cron.schedule('vuorokone-expire-offers', '* * * * *', $$select private.expire_due_offers()$$);

-- ---------------------------------------------------------------------------
-- Undo history and reset now include offers and override approvals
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
    'check_ins', (select coalesce(jsonb_agg(to_jsonb(c) order by c.visit_id), '[]') from public.check_ins c),
    'offers', (select coalesce(jsonb_agg(to_jsonb(f) order by f.id), '[]') from public.offers f)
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
  delete from public.offers where true;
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
    override_approved_by = s.override_approved_by,
    note = s.note
  from jsonb_populate_recordset(null::public.visits, p_state -> 'visits') s
  where v.id = s.id;

  insert into public.absences
  select * from jsonb_populate_recordset(null::public.absences, p_state -> 'absences');

  insert into public.activity_log overriding system value
  select * from jsonb_populate_recordset(null::public.activity_log, p_state -> 'activity_log');

  insert into public.outbox overriding system value
  select * from jsonb_populate_recordset(null::public.outbox, p_state -> 'outbox');

  insert into public.check_ins
  select * from jsonb_populate_recordset(null::public.check_ins, coalesce(p_state -> 'check_ins', '[]'));

  -- Snapshots taken before this migration have no offers key.
  insert into public.offers overriding system value
  select * from jsonb_populate_recordset(null::public.offers, coalesce(p_state -> 'offers', '[]'));
end;
$$;

update private.seed_state set state = state || jsonb_build_object('offers', '[]'::jsonb);

-- ---------------------------------------------------------------------------
-- Sick report: a sick cleaner's open offers are withdrawn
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
  update public.offers set status = 'withdrawn' where cleaner_id = p_cleaner_id and status = 'open';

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
        override_reason = null,
        override_approved_by = null
      where id = v.id;
    end if;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Offer actions
-- ---------------------------------------------------------------------------

-- Staff: offer a visit to 1-3 cleaners who pass every rule. The SMS drafts
-- (translated on the client) are stored in the outbox, one per cleaner.
create or replace function public.create_offers(p_visit_id text, p_cleaner_ids text[], p_sms_bodies text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.visits;
  n int := coalesce(cardinality(p_cleaner_ids), 0);
  i int;
  names text[] := '{}';
  c public.cleaners;
begin
  perform private.require_staff();
  perform private.expire_due_offers();

  select * into v from public.visits where id = p_visit_id for update;
  if v.id is null then
    perform private.fail('NOT_FOUND', jsonb_build_object('id', p_visit_id));
  end if;
  if v.status not in ('uncovered', 'escalated') then
    perform private.fail('NOT_ASSIGNABLE', jsonb_build_object('status', v.status));
  end if;
  if n not between 1 and 3
     or coalesce(cardinality(p_sms_bodies), 0) <> n
     or (select count(distinct x) from unnest(p_cleaner_ids) x) <> n then
    perform private.fail('BAD_REQUEST');
  end if;
  if exists (select 1 from public.offers where visit_id = p_visit_id and status = 'open') then
    perform private.fail('OFFERS_OPEN');
  end if;

  for i in 1..n loop
    select * into c from public.cleaners where id = p_cleaner_ids[i] for update;
    if c.id is null then
      perform private.fail('NOT_FOUND', jsonb_build_object('id', p_cleaner_ids[i]));
    end if;
    -- Only cleaners who pass every rule; overrides need the dispatcher's own decision.
    if cardinality(private.rule_violations(p_visit_id, c.id)) > 0 then
      perform private.fail('RULE_BLOCKED', to_jsonb(private.rule_violations(p_visit_id, c.id)));
    end if;
    names := names || c.name;
  end loop;

  perform private.push_snapshot();
  for i in 1..n loop
    insert into public.offers (visit_id, cleaner_id, expires_at)
    values (p_visit_id, p_cleaner_ids[i], now() + interval '15 minutes');
    insert into public.outbox (kind, visit_id, recipient_name, phone, body, at_min)
    select 'sms', p_visit_id, cl.name, cc.phone, p_sms_bodies[i], private.now_min()
    from public.cleaners cl join public.cleaner_contacts cc on cc.cleaner_id = cl.id
    where cl.id = p_cleaner_ids[i];
  end loop;
  perform private.add_log('offer', p_visit_id, null, array_to_string(names, ', '));
end;
$$;

-- Cleaner: take an offered visit. First one wins.
create or replace function public.accept_offer(p_offer_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me text := private.app_cleaner_id();
  o public.offers;
  v public.visits;
begin
  if me is null then
    perform private.fail('FORBIDDEN');
  end if;
  perform 1 from public.cleaners where id = me for update;

  select * into o from public.offers where id = p_offer_id and cleaner_id = me;
  if o.id is null then
    perform private.fail('NOT_FOUND', jsonb_build_object('id', p_offer_id));
  end if;

  -- Lock the visit: a second cleaner accepting at the same moment waits
  -- here, then sees the visit already taken.
  select * into v from public.visits where id = o.visit_id for update;
  select * into o from public.offers where id = p_offer_id for update;

  if o.status in ('filled', 'accepted') or v.status not in ('uncovered', 'escalated') then
    perform private.fail('ALREADY_FILLED');
  end if;
  if o.status = 'expired' or (o.status = 'open' and o.expires_at <= now()) then
    perform private.fail('OFFER_EXPIRED');
  end if;
  if o.status <> 'open' then
    perform private.fail('OFFER_CLOSED');
  end if;
  -- Her day may have changed since the offer was sent.
  if cardinality(private.rule_violations(v.id, me)) > 0 then
    perform private.fail('RULE_BLOCKED', to_jsonb(private.rule_violations(v.id, me)));
  end if;

  perform private.push_snapshot();
  update public.offers set status = 'accepted' where id = p_offer_id;
  -- The trigger marks every other open offer for this visit "filled".
  update public.visits set cleaner_id = me, status = 'covered', override_reason = null, override_approved_by = null
  where id = v.id;
  perform private.add_log('offer_accepted', v.id, me, null);
end;
$$;

create or replace function public.decline_offer(p_offer_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me text := private.app_cleaner_id();
  o public.offers;
begin
  if me is null then
    perform private.fail('FORBIDDEN');
  end if;
  select * into o from public.offers where id = p_offer_id and cleaner_id = me for update;
  if o.id is null then
    perform private.fail('NOT_FOUND', jsonb_build_object('id', p_offer_id));
  end if;
  if o.status in ('filled', 'accepted') then
    perform private.fail('ALREADY_FILLED');
  end if;
  if o.status = 'expired' or (o.status = 'open' and o.expires_at <= now()) then
    perform private.fail('OFFER_EXPIRED');
  end if;
  if o.status <> 'open' then
    perform private.fail('OFFER_CLOSED');
  end if;

  perform private.push_snapshot();
  update public.offers set status = 'declined' where id = p_offer_id;
  perform private.add_log('offer_declined', o.visit_id, me, null);
end;
$$;

-- Staff: take back the open offers for a visit.
create or replace function public.withdraw_offers(p_visit_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_staff();
  perform 1 from public.visits where id = p_visit_id for update;
  if not exists (select 1 from public.offers where visit_id = p_visit_id and status = 'open') then
    perform private.fail('NO_OPEN_OFFERS');
  end if;
  perform private.push_snapshot();
  update public.offers set status = 'withdrawn' where visit_id = p_visit_id and status = 'open';
  perform private.add_log('offers_withdrawn', p_visit_id, null, null);
end;
$$;

-- ---------------------------------------------------------------------------
-- Supervisor decisions
-- ---------------------------------------------------------------------------

create or replace function private.require_supervisor()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if private.app_role() is distinct from 'supervisor' then
    perform private.fail('FORBIDDEN');
  end if;
end;
$$;

-- Approve an override (or acknowledge a visit that was in progress when its
-- cleaner fell ill): the visit stays as it is and counts as covered.
create or replace function public.approve_override(p_visit_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.visits;
begin
  perform private.require_supervisor();
  select * into v from public.visits where id = p_visit_id for update;
  if v.id is null then
    perform private.fail('NOT_FOUND', jsonb_build_object('id', p_visit_id));
  end if;
  if v.status <> 'warning' then
    perform private.fail('NOT_ASSIGNABLE', jsonb_build_object('status', v.status));
  end if;

  perform private.push_snapshot();
  update public.visits set status = 'covered', override_approved_by = auth.uid() where id = p_visit_id;
  perform private.add_log('override_approved', p_visit_id, v.cleaner_id, null);
end;
$$;

-- Reject: the visit goes back to the dispatcher as uncovered, and the
-- cleaner gets a message draft that it was taken off her.
create or replace function public.reject_override(p_visit_id text, p_sms_body text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.visits;
begin
  perform private.require_supervisor();
  select * into v from public.visits where id = p_visit_id for update;
  if v.id is null then
    perform private.fail('NOT_FOUND', jsonb_build_object('id', p_visit_id));
  end if;
  if v.status <> 'warning' then
    perform private.fail('NOT_ASSIGNABLE', jsonb_build_object('status', v.status));
  end if;
  if exists (select 1 from public.check_ins where visit_id = p_visit_id) then
    perform private.fail('ALREADY_STARTED');
  end if;

  perform private.push_snapshot();
  update public.visits set
    original_cleaner_id = coalesce(original_cleaner_id, v.cleaner_id),
    cleaner_id = null,
    status = 'uncovered',
    override_reason = null,
    override_approved_by = null,
    note = null
  where id = p_visit_id;
  perform private.add_log('override_rejected', p_visit_id, v.cleaner_id, null);
  insert into public.outbox (kind, visit_id, recipient_name, phone, body, at_min)
  select 'sms', p_visit_id, c.name, cc.phone, p_sms_body, private.now_min()
  from public.cleaners c join public.cleaner_contacts cc on cc.cleaner_id = c.id
  where c.id = v.cleaner_id;
end;
$$;

-- Escalated visit: an outside substitute does it, or it is cancelled
-- (with a customer message draft).
create or replace function public.resolve_escalation(p_visit_id text, p_outcome text, p_customer_body text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.visits;
begin
  perform private.require_supervisor();
  if p_outcome not in ('external', 'cancelled') then
    perform private.fail('BAD_REQUEST');
  end if;
  select * into v from public.visits where id = p_visit_id for update;
  if v.id is null then
    perform private.fail('NOT_FOUND', jsonb_build_object('id', p_visit_id));
  end if;
  if v.status <> 'escalated' then
    perform private.fail('NOT_ASSIGNABLE', jsonb_build_object('status', v.status));
  end if;

  perform private.push_snapshot();
  update public.visits set status = p_outcome, cleaner_id = null where id = p_visit_id;
  perform private.add_log(p_outcome, p_visit_id, null, null);
  if p_outcome = 'cancelled' then
    insert into public.outbox (kind, visit_id, recipient_name, phone, body, at_min)
    select 'customer', p_visit_id, k.name, kc.phone, p_customer_body, private.now_min()
    from public.customers k join public.customer_contacts kc on kc.customer_id = k.id
    where k.id = v.customer_id;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Who may call what
-- ---------------------------------------------------------------------------

revoke all on function
  private.expire_due_offers(),
  private.require_supervisor()
from public, anon, authenticated;

revoke all on function
  public.expire_offers(),
  public.create_offers(text, text[], text[]),
  public.accept_offer(bigint),
  public.decline_offer(bigint),
  public.withdraw_offers(text),
  public.approve_override(text),
  public.reject_override(text, text),
  public.resolve_escalation(text, text, text)
from public, anon;

grant execute on function
  public.expire_offers(),
  public.create_offers(text, text[], text[]),
  public.accept_offer(bigint),
  public.decline_offer(bigint),
  public.withdraw_offers(text),
  public.approve_override(text),
  public.reject_override(text, text),
  public.resolve_escalation(text, text, text)
to authenticated;
