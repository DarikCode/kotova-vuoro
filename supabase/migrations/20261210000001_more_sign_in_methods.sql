-- More ways to sign in, next to email + password and the email link:
--   * phone number + password: a number the person saves for themself;
--   * passkeys (Face ID, Touch ID, Windows Hello): added in the profile;
--   * QR code: a signed-in phone approves a sign-in shown on another screen.
-- The checks run in the `sign-in` server function with the service role.
-- These tables are its working storage; people only see and remove their
-- own phone number and passkeys.

-- ---------------------------------------------------------------------------
-- Phone number for signing in
-- ---------------------------------------------------------------------------

-- Kept apart from profiles, which colleagues can read.
create table public.sign_in_phones (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  -- International format, e.g. +358401234567.
  phone text not null unique check (phone ~ '^\+[1-9][0-9]{6,14}$'),
  created_at timestamptz not null default now()
);
alter table public.sign_in_phones enable row level security;
revoke all on public.sign_in_phones from anon, authenticated;
grant select on public.sign_in_phones to authenticated;
create policy "own sign-in phone" on public.sign_in_phones for select to authenticated using (user_id = auth.uid());

-- Saves (or with null/empty, removes) the signed-in person's own number.
create function public.set_sign_in_phone(p_phone text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_phone text := nullif(btrim(coalesce(p_phone, '')), '');
begin
  if auth.uid() is null then perform private.fail('not_allowed'); end if;
  if v_phone is null then
    delete from public.sign_in_phones where user_id = auth.uid();
    return;
  end if;
  if v_phone !~ '^\+[1-9][0-9]{6,14}$' then perform private.fail('invalid_input'); end if;
  if exists (select 1 from public.sign_in_phones where phone = v_phone and user_id <> auth.uid()) then
    perform private.fail('duplicate');
  end if;
  insert into public.sign_in_phones (user_id, phone) values (auth.uid(), v_phone)
  on conflict (user_id) do update set phone = excluded.phone, created_at = now();
end;
$$;

-- Failed phone sign-ins, so passwords can't be guessed endlessly.
create table private.sign_in_attempts (
  key text not null,
  at timestamptz not null default now()
);
create index sign_in_attempts_key_idx on private.sign_in_attempts (key, at);

-- ---------------------------------------------------------------------------
-- Passkeys
-- ---------------------------------------------------------------------------

create table public.passkeys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  credential_id text not null unique,
  public_key text not null,          -- base64url
  counter bigint not null default 0,
  transports text[] not null default '{}',
  device_name text not null check (char_length(device_name) between 1 and 60),
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
create index passkeys_user_idx on public.passkeys (user_id);
alter table public.passkeys enable row level security;
revoke all on public.passkeys from anon, authenticated;
grant select (id, user_id, device_name, created_at, last_used_at), delete on public.passkeys to authenticated;
create policy "own passkeys" on public.passkeys for select to authenticated using (user_id = auth.uid());
create policy "remove own passkeys" on public.passkeys for delete to authenticated using (user_id = auth.uid());

-- One-time WebAuthn challenges (five minutes).
create table private.passkey_challenges (
  id uuid primary key default gen_random_uuid(),
  challenge text not null,
  purpose text not null check (purpose in ('register', 'sign_in')),
  user_id uuid references public.profiles (id) on delete cascade,
  expires_at timestamptz not null default now() + interval '5 minutes'
);

-- ---------------------------------------------------------------------------
-- QR sign-in
-- ---------------------------------------------------------------------------

-- The screen that wants to sign in holds `poll_secret`; the QR code carries
-- `approve_code`. Only hashes are stored. The approving phone must also pick
-- the number shown next to the code, so a code someone else sends you can't
-- be approved by accident.
create table private.qr_sign_ins (
  id uuid primary key default gen_random_uuid(),
  poll_secret_hash text not null,
  approve_code_hash text not null,
  match_number smallint not null check (match_number between 10 and 99),
  choices smallint[] not null,
  user_agent text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'used')),
  user_id uuid references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '3 minutes'
);

create function private.sha256(p text) returns text
language sql immutable set search_path = '' as $$
  select encode(extensions.digest(p, 'sha256'), 'hex');
$$;

-- What the approving phone shows: the other device and the number choices.
create function public.qr_sign_in_info(p_id uuid, p_code text)
returns table (status text, choices smallint[], user_agent text, created_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  q private.qr_sign_ins;
begin
  if auth.uid() is null then perform private.fail('not_allowed'); end if;
  select * into q from private.qr_sign_ins where id = p_id and approve_code_hash = private.sha256(coalesce(p_code, ''));
  if not found then perform private.fail('not_found'); end if;
  return query select case when q.status = 'pending' and q.expires_at <= now() then 'expired' else q.status end,
                      q.choices, q.user_agent, q.created_at;
end;
$$;

-- Approves with the number picked. A wrong number ends the request for good.
create function public.approve_qr_sign_in(p_id uuid, p_code text, p_number integer) returns void
language plpgsql security definer set search_path = '' as $$
declare
  q private.qr_sign_ins;
begin
  if auth.uid() is null then perform private.fail('not_allowed'); end if;
  select * into q from private.qr_sign_ins where id = p_id and approve_code_hash = private.sha256(coalesce(p_code, '')) for update;
  if not found then perform private.fail('not_found'); end if;
  if q.status <> 'pending' or q.expires_at <= now() then perform private.fail('not_open'); end if;
  if p_number is distinct from q.match_number then
    update private.qr_sign_ins set status = 'rejected' where id = q.id;
    return; -- the caller reads the result with qr_sign_in_info
  end if;
  update private.qr_sign_ins set status = 'approved', user_id = auth.uid() where id = q.id;
end;
$$;

create function public.reject_qr_sign_in(p_id uuid, p_code text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then perform private.fail('not_allowed'); end if;
  update private.qr_sign_ins set status = 'rejected'
  where id = p_id and approve_code_hash = private.sha256(coalesce(p_code, '')) and status = 'pending';
end;
$$;

-- Old rows go away every hour.
select cron.schedule('vuorokone-sign-in-cleanup', '7 * * * *', $$
  delete from private.qr_sign_ins where expires_at < now() - interval '1 hour';
  delete from private.passkey_challenges where expires_at < now() - interval '1 hour';
  delete from private.sign_in_attempts where at < now() - interval '1 day';
$$);

-- ---------------------------------------------------------------------------
-- Calls for the `sign-in` server function only (service role)
-- ---------------------------------------------------------------------------

-- The account email for a phone number, or null. Refused after five failed
-- tries for the number in fifteen minutes.
create function public.srv_phone_account(p_phone text) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from private.sign_in_attempts where key = 'phone:' || p_phone and at > now() - interval '15 minutes') >= 5 then
    perform private.fail('rate_limited');
  end if;
  return (select p.email::text from public.sign_in_phones sp join public.profiles p on p.id = sp.user_id where sp.phone = p_phone);
end;
$$;

create function public.srv_sign_in_failed(p_key text) returns void
language sql security definer set search_path = '' as $$
  insert into private.sign_in_attempts (key) values (left(p_key, 100));
$$;

create function public.srv_new_challenge(p_challenge text, p_purpose text, p_user uuid) returns uuid
language sql security definer set search_path = '' as $$
  insert into private.passkey_challenges (challenge, purpose, user_id) values (p_challenge, p_purpose, p_user) returning id;
$$;

-- Hands out a challenge once; null when unknown, used or expired.
create function public.srv_take_challenge(p_id uuid, p_purpose text)
returns table (challenge text, user_id uuid)
language sql security definer set search_path = '' as $$
  delete from private.passkey_challenges c
  where c.id = p_id and c.purpose = p_purpose and c.expires_at > now()
  returning c.challenge, c.user_id;
$$;

-- A new QR sign-in. At most 500 waiting at once, so nobody can fill the table.
create function public.srv_qr_start(p_poll_hash text, p_code_hash text, p_number integer, p_choices integer[], p_user_agent text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if (select count(*) from private.qr_sign_ins where status = 'pending' and expires_at > now()) >= 500 then
    perform private.fail('rate_limited');
  end if;
  insert into private.qr_sign_ins (poll_secret_hash, approve_code_hash, match_number, choices, user_agent)
  values (p_poll_hash, p_code_hash, p_number, p_choices::smallint[], left(p_user_agent, 300))
  returning id into v_id;
  return v_id;
end;
$$;

-- Where a QR sign-in stands. An approved one is handed over once: it turns
-- 'used' and its person is returned.
create function public.srv_qr_poll(p_id uuid, p_poll_hash text)
returns table (status text, user_id uuid)
language plpgsql security definer set search_path = '' as $$
declare
  q private.qr_sign_ins;
begin
  select * into q from private.qr_sign_ins where id = p_id and poll_secret_hash = p_poll_hash for update;
  if not found then return query select 'unknown'::text, null::uuid; return; end if;
  if q.status = 'approved' then
    update private.qr_sign_ins set status = 'used' where id = q.id;
    return query select 'approved'::text, q.user_id;
    return;
  end if;
  if q.status = 'pending' and q.expires_at <= now() then return query select 'expired'::text, null::uuid; return; end if;
  return query select q.status, null::uuid;
end;
$$;

grant select, insert, update, delete on public.passkeys to service_role;
grant select on public.sign_in_phones to service_role;

revoke all on function private.sha256(text) from public, anon, authenticated;
revoke all on function public.set_sign_in_phone(text), public.qr_sign_in_info(uuid, text),
  public.approve_qr_sign_in(uuid, text, integer), public.reject_qr_sign_in(uuid, text) from public, anon;
grant execute on function public.set_sign_in_phone(text), public.qr_sign_in_info(uuid, text),
  public.approve_qr_sign_in(uuid, text, integer), public.reject_qr_sign_in(uuid, text) to authenticated;

revoke all on function public.srv_phone_account(text), public.srv_sign_in_failed(text), public.srv_new_challenge(text, text, uuid),
  public.srv_take_challenge(uuid, text), public.srv_qr_start(text, text, integer, integer[], text), public.srv_qr_poll(uuid, text)
  from public, anon, authenticated;
grant execute on function public.srv_phone_account(text), public.srv_sign_in_failed(text), public.srv_new_challenge(text, text, uuid),
  public.srv_take_challenge(uuid, text), public.srv_qr_start(text, text, integer, integer[], text), public.srv_qr_poll(uuid, text)
  to service_role;
