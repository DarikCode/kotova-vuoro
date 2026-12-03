// Sign-in methods that need a server: phone number + password, passkeys
// (Face ID / Touch ID / Windows Hello) and QR codes. Each one ends the same
// way: the person is known, and a normal Supabase session is made for them.
//
// POST { action, ... } -> JSON. Errors are { error: code } with codes the
// app already translates (invalid_credentials, rate_limited, ...).
//
// Secrets (set in the hosted project): ALLOWED_ORIGINS, a comma-separated
// list of the app's addresses, e.g. "https://vuorokone.example.fi". Passkeys
// and QR codes only work from those addresses.
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.120.0";
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from "npm:@simplewebauthn/server@14.1.0";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ALLOWED_ORIGINS = (
  Deno.env.get("ALLOWED_ORIGINS") ?? "http://localhost:5174,http://127.0.0.1:5174,http://localhost:4174,http://127.0.0.1:4174"
)
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

class Refused extends Error {
  constructor(public code: string, public status = 400) {
    super(code);
  }
}

function cors(origin: string | null): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0] ?? "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };
}

const json = (body: unknown, status: number, origin: string | null) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(origin), "Content-Type": "application/json" } });

/** The app's own address, from the browser's Origin header; passkeys are bound to its host name. */
function appOrigin(req: Request): { origin: string; rpID: string } {
  const origin = req.headers.get("Origin");
  if (!origin || !ALLOWED_ORIGINS.includes(origin)) throw new Refused("not_allowed", 403);
  return { origin, rpID: new URL(origin).hostname };
}

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await admin.rpc(fn, args);
  if (error) {
    if (error.message === "rate_limited") throw new Refused("rate_limited", 429);
    throw error;
  }
  return data as T;
}

/** A normal Supabase session for the person, made without their password. */
async function sessionFor(userId: string) {
  const { data: user, error } = await admin.auth.admin.getUserById(userId);
  if (error || !user.user?.email) throw new Refused("invalid_credentials", 401);
  const { data: link, error: linkError } = await admin.auth.admin.generateLink({ type: "magiclink", email: user.user.email });
  if (linkError) throw linkError;
  const anon = createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error: otpError } = await anon.auth.verifyOtp({ type: "magiclink", token_hash: link.properties.hashed_token });
  if (otpError || !data.session) throw otpError ?? new Error("no session");
  return { access_token: data.session.access_token, refresh_token: data.session.refresh_token };
}

/** The signed-in caller, for adding a passkey. */
async function caller(req: Request): Promise<{ id: string; email: string; name: string }> {
  const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) throw new Refused("not_allowed", 401);
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) throw new Refused("not_allowed", 401);
  const { data: profile } = await admin.from("profiles").select("display_name, email").eq("id", data.user.id).maybeSingle();
  if (!profile) throw new Refused("not_allowed", 403);
  return { id: data.user.id, email: profile.email as string, name: profile.display_name as string };
}

const b64url = {
  encode(bytes: Uint8Array): string {
    let s = "";
    for (const b of bytes) s += String.fromCharCode(b);
    return btoa(s).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
  },
  decode(text: string): Uint8Array {
    const s = atob(text.replaceAll("-", "+").replaceAll("_", "/") + "===".slice((text.length + 3) % 4));
    return Uint8Array.from(s, (c) => c.charCodeAt(0));
  },
};

const randomToken = () => b64url.encode(crypto.getRandomValues(new Uint8Array(32)));
async function sha256(text: string): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  return [...hash].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Two-digit numbers 10–99, all different. */
function numbers(count: number): number[] {
  const out = new Set<number>();
  while (out.size < count) out.add(10 + (crypto.getRandomValues(new Uint32Array(1))[0]! % 90));
  return [...out];
}

// ------------------------------------------------------------------ actions

type Body = Record<string, unknown>;
const text = (v: unknown, max = 2000) => (typeof v === "string" && v.length <= max ? v : null);

const actions: Record<string, (req: Request, body: Body) => Promise<unknown>> = {
  /** Phone number + password. The number must be in international form (+358…). */
  async phone(_req, body) {
    const phone = text(body.phone, 20);
    const password = text(body.password, 200);
    if (!phone || !/^\+[1-9][0-9]{6,14}$/.test(phone) || !password) throw new Refused("invalid_credentials", 401);
    const email = await rpc<string | null>("srv_phone_account", { p_phone: phone });
    if (email) {
      const anon = createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
      const { data } = await anon.auth.signInWithPassword({ email, password });
      if (data.session) return { access_token: data.session.access_token, refresh_token: data.session.refresh_token };
    }
    await rpc("srv_sign_in_failed", { p_key: `phone:${phone}` });
    throw new Refused("invalid_credentials", 401);
  },

  async "passkey-register-options"(req) {
    const { rpID } = appOrigin(req);
    const me = await caller(req);
    const { data: existing } = await admin.from("passkeys").select("credential_id, transports").eq("user_id", me.id);
    const options = await generateRegistrationOptions({
      rpName: "Vuorokone",
      rpID,
      userName: me.email,
      userDisplayName: me.name,
      userID: new TextEncoder().encode(me.id),
      attestationType: "none",
      excludeCredentials: (existing ?? []).map((c) => ({ id: c.credential_id as string, transports: c.transports as string[] })),
      authenticatorSelection: { residentKey: "required", userVerification: "required" },
    });
    const challengeId = await rpc<string>("srv_new_challenge", { p_challenge: options.challenge, p_purpose: "register", p_user: me.id });
    return { challengeId, options };
  },

  async "passkey-register-verify"(req, body) {
    const { origin, rpID } = appOrigin(req);
    const me = await caller(req);
    const name = (text(body.deviceName, 60) ?? "").trim() || "Passkey";
    const [taken] = await rpc<{ challenge: string; user_id: string }[]>("srv_take_challenge", { p_id: body.challengeId, p_purpose: "register" });
    if (!taken || taken.user_id !== me.id) throw new Refused("not_open");
    const result = await verifyRegistrationResponse({
      response: body.response as never,
      expectedChallenge: taken.challenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      requireUserVerification: true,
    });
    if (!result.verified) throw new Refused("invalid_credentials");
    const c = result.registrationInfo.credential;
    const { error } = await admin.from("passkeys").insert({
      user_id: me.id,
      credential_id: c.id,
      public_key: b64url.encode(c.publicKey),
      counter: c.counter,
      transports: c.transports ?? [],
      device_name: name,
    });
    if (error) throw error.code === "23505" ? new Refused("duplicate") : error;
    return { ok: true };
  },

  async "passkey-options"(req) {
    const { rpID } = appOrigin(req);
    // No list of allowed keys: the device offers the passkeys it has for this site.
    const options = await generateAuthenticationOptions({ rpID, userVerification: "required" });
    const challengeId = await rpc<string>("srv_new_challenge", { p_challenge: options.challenge, p_purpose: "sign_in", p_user: null });
    return { challengeId, options };
  },

  async passkey(req, body) {
    const { origin, rpID } = appOrigin(req);
    const response = body.response as { id?: unknown } | undefined;
    const credentialId = text(response?.id, 1000);
    const [taken] = await rpc<{ challenge: string }[]>("srv_take_challenge", { p_id: body.challengeId, p_purpose: "sign_in" });
    if (!taken || !credentialId) throw new Refused("not_open");
    const { data: key } = await admin.from("passkeys").select("*").eq("credential_id", credentialId).maybeSingle();
    if (!key) throw new Refused("unknown_passkey", 401);
    const result = await verifyAuthenticationResponse({
      response: body.response as never,
      expectedChallenge: taken.challenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      requireUserVerification: true,
      credential: {
        id: key.credential_id as string,
        publicKey: b64url.decode(key.public_key as string),
        counter: Number(key.counter),
        transports: key.transports as string[],
      },
    });
    if (!result.verified) throw new Refused("invalid_credentials", 401);
    await admin
      .from("passkeys")
      .update({ counter: result.authenticationInfo.newCounter, last_used_at: new Date().toISOString() })
      .eq("id", key.id);
    return await sessionFor(key.user_id as string);
  },

  /** The screen that wants to sign in asks for a QR code. */
  async "qr-start"(req) {
    const { origin } = appOrigin(req);
    const pollSecret = randomToken();
    const approveCode = randomToken();
    const choices = numbers(3);
    const number = choices[Math.floor(Math.random() * 3)]!;
    const id = await rpc<string>("srv_qr_start", {
      p_poll_hash: await sha256(pollSecret),
      p_code_hash: await sha256(approveCode),
      p_number: number,
      p_choices: choices,
      p_user_agent: req.headers.get("User-Agent") ?? "",
    });
    return { id, pollSecret, number, url: `${origin}/qr/${id}#${approveCode}`, expiresInSeconds: 180 };
  },

  /** The same screen asks every few seconds whether a phone approved it. */
  async "qr-poll"(_req, body) {
    const id = text(body.id, 40);
    const pollSecret = text(body.pollSecret, 100);
    if (!id || !pollSecret) throw new Refused("not_found", 404);
    const [row] = await rpc<{ status: string; user_id: string | null }[]>("srv_qr_poll", { p_id: id, p_poll_hash: await sha256(pollSecret) });
    if (row?.status === "approved" && row.user_id) return { status: "approved", session: await sessionFor(row.user_id) };
    return { status: row?.status ?? "unknown" };
  },
};

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin");
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(origin) });
  if (req.method !== "POST") return json({ error: "not_found" }, 405, origin);
  try {
    const body = (await req.json()) as Body;
    const action = actions[String(body.action)];
    if (!action) throw new Refused("not_found", 404);
    return json(await action(req, body), 200, origin);
  } catch (e) {
    if (e instanceof Refused) return json({ error: e.code }, e.status, origin);
    console.error(e);
    return json({ error: "unknown" }, 500, origin);
  }
});
