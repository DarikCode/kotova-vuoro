/**
 * Sign-in methods that go through the `sign-in` server function: phone
 * number + password, passkeys (Face ID / Touch ID / Windows Hello) and QR
 * codes. Each returns a normal Supabase session, which is then set here, so
 * the rest of the app sees an ordinary sign-in.
 */
import { browserSupportsWebAuthn, startAuthentication, startRegistration, WebAuthnError } from "@simplewebauthn/browser";
import { useMutation, useQuery } from "@tanstack/react-query";
import { run, useInvalidate } from "@/app/setupData";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/lib/config";
import { requireSupabase, supabase } from "@/lib/supabase";

interface Tokens {
  access_token: string;
  refresh_token: string;
}

/** Calls the server function; failures become Errors whose message is the error code. */
async function call<T>(action: string, body: Record<string, unknown> = {}, withSession = false): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json", apikey: SUPABASE_PUBLISHABLE_KEY ?? "" };
  if (withSession) {
    const { data } = await requireSupabase().auth.getSession();
    if (data.session) headers.Authorization = `Bearer ${data.session.access_token}`;
  }
  let res: Response;
  try {
    res = await fetch(`${SUPABASE_URL}/functions/v1/sign-in`, { method: "POST", headers, body: JSON.stringify({ action, ...body }) });
  } catch {
    throw new Error("network");
  }
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok || data.error) throw Object.assign(new Error(data.error ?? "unknown"), { status: res.status });
  return data;
}

async function applyTokens(tokens: Tokens): Promise<void> {
  const { error } = await requireSupabase().auth.setSession(tokens);
  if (error) throw error;
}

export async function signInWithPhone(phone: string, password: string): Promise<void> {
  await applyTokens(await call<Tokens>("phone", { phone, password }));
}

/** Whether this browser can use passkeys at all. */
export const passkeysSupported = (): boolean => Boolean(supabase) && browserSupportsWebAuthn();

/** A cancelled or timed-out Face ID / Touch ID prompt, as an error code. */
function passkeyError(e: unknown): Error {
  if (e instanceof WebAuthnError || (e instanceof Error && e.name === "NotAllowedError")) return new Error("passkey_cancelled");
  return e instanceof Error ? e : new Error("unknown");
}

export async function signInWithPasskey(): Promise<void> {
  const { challengeId, options } = await call<{ challengeId: string; options: Parameters<typeof startAuthentication>[0]["optionsJSON"] }>(
    "passkey-options",
  );
  let response;
  try {
    response = await startAuthentication({ optionsJSON: options });
  } catch (e) {
    throw passkeyError(e);
  }
  await applyTokens(await call<Tokens>("passkey", { challengeId, response }));
}

/** A short name for this device, shown in the profile's passkey list. */
export function deviceName(userAgent = navigator.userAgent): string {
  if (/iPhone/.test(userAgent)) return "iPhone";
  if (/iPad/.test(userAgent)) return "iPad";
  if (/Android/.test(userAgent)) return "Android";
  if (/Mac OS X/.test(userAgent)) return "Mac";
  if (/Windows/.test(userAgent)) return "Windows";
  if (/Linux/.test(userAgent)) return "Linux";
  return "Passkey";
}

// ------------------------------------------------------------------ QR codes

export interface QrStart {
  id: string;
  pollSecret: string;
  number: number;
  url: string;
  expiresInSeconds: number;
}

export const startQrSignIn = () => call<QrStart>("qr-start");

/** "approved" means the session is already set. */
export async function pollQrSignIn(q: QrStart): Promise<"pending" | "approved" | "rejected" | "expired" | "unknown"> {
  const r = await call<{ status: string; session?: Tokens }>("qr-poll", { id: q.id, pollSecret: q.pollSecret });
  if (r.status === "approved" && r.session) {
    await applyTokens(r.session);
    return "approved";
  }
  return (["pending", "rejected", "expired"].includes(r.status) ? r.status : "unknown") as "pending" | "rejected" | "expired" | "unknown";
}

// ------------------------------------------------------------------ profile: phone and passkeys

const db = () => requireSupabase();
const keys = { methods: (userId: string) => ["sign-in-methods", userId] as const };

export interface Passkey {
  id: string;
  deviceName: string;
  createdAt: Date;
  lastUsedAt: Date | null;
}

/** The person's own sign-in phone number and passkeys. */
export function useSignInMethods(userId: string) {
  return useQuery({
    queryKey: keys.methods(userId),
    queryFn: async (): Promise<{ phone: string | null; passkeys: Passkey[] }> => {
      const [phone, passkeys] = await Promise.all([
        run(db().from("sign_in_phones").select("phone").eq("user_id", userId).maybeSingle()),
        run(db().from("passkeys").select("id, device_name, created_at, last_used_at").eq("user_id", userId).order("created_at")),
      ]);
      return {
        phone: (phone as { phone: string } | null)?.phone ?? null,
        passkeys: ((passkeys ?? []) as Record<string, string | null>[]).map((p) => ({
          id: p.id!,
          deviceName: p.device_name!,
          createdAt: new Date(p.created_at!),
          lastUsedAt: p.last_used_at ? new Date(p.last_used_at) : null,
        })),
      };
    },
  });
}

export function useSetSignInPhone(userId: string) {
  const done = useInvalidate(keys.methods(userId));
  return useMutation({
    mutationFn: async (phone: string | null) => {
      await run(db().rpc("set_sign_in_phone", { p_phone: phone }));
    },
    onSuccess: done,
  });
}

export function useAddPasskey(userId: string) {
  const done = useInvalidate(keys.methods(userId));
  return useMutation({
    mutationFn: async (name: string) => {
      const { challengeId, options } = await call<{ challengeId: string; options: Parameters<typeof startRegistration>[0]["optionsJSON"] }>(
        "passkey-register-options",
        {},
        true,
      );
      let response;
      try {
        response = await startRegistration({ optionsJSON: options });
      } catch (e) {
        throw passkeyError(e);
      }
      await call("passkey-register-verify", { challengeId, response, deviceName: name }, true);
    },
    onSuccess: done,
  });
}

export function useRemovePasskey(userId: string) {
  const done = useInvalidate(keys.methods(userId));
  return useMutation({
    mutationFn: async (id: string) => {
      await run(db().from("passkeys").delete().eq("id", id));
    },
    onSuccess: done,
  });
}

// ------------------------------------------------------------------ approving a QR sign-in

export interface QrInfo {
  status: "pending" | "approved" | "rejected" | "used" | "expired";
  choices: number[];
  userAgent: string | null;
  createdAt: Date;
}

export async function qrInfo(id: string, code: string): Promise<QrInfo> {
  const rows = (await run(db().rpc("qr_sign_in_info", { p_id: id, p_code: code }))) as
    | { status: QrInfo["status"]; choices: number[]; user_agent: string | null; created_at: string }[]
    | null;
  const r = rows?.[0];
  if (!r) throw new Error("not_found");
  return { status: r.status, choices: r.choices, userAgent: r.user_agent, createdAt: new Date(r.created_at) };
}

export async function approveQr(id: string, code: string, number: number): Promise<void> {
  await run(db().rpc("approve_qr_sign_in", { p_id: id, p_code: code, p_number: number }));
}

export async function rejectQr(id: string, code: string): Promise<void> {
  await run(db().rpc("reject_qr_sign_in", { p_id: id, p_code: code }));
}

// ------------------------------------------------------------------ Google and X

export type OAuthProvider = "google" | "x";
export const OAUTH_PROVIDERS: OAuthProvider[] = ["google", "x"];

/**
 * Which of Google and X are switched on in Supabase Auth. Buttons for the
 * others stay hidden: a click would only reach an error page.
 */
export function useOAuthProviders() {
  return useQuery({
    queryKey: ["auth-providers"],
    enabled: Boolean(SUPABASE_URL),
    staleTime: Infinity,
    retry: false,
    queryFn: async (): Promise<OAuthProvider[]> => {
      const res = await fetch(`${SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: SUPABASE_PUBLISHABLE_KEY ?? "" } });
      if (!res.ok) return [];
      const { external } = (await res.json()) as { external?: Record<string, boolean> };
      return OAUTH_PROVIDERS.filter((p) => external?.[p] === true);
    },
  });
}

/**
 * Leaves for Google's or X's sign-in page; they send the person back to
 * /auth/callback. Only invited addresses get an account (the database's
 * before_user_created check); an existing account with the same confirmed
 * address is used as it is.
 */
export async function signInWithProvider(provider: OAuthProvider, next: string | null): Promise<void> {
  const back = new URL("/auth/callback", window.location.origin);
  if (next) back.searchParams.set("next", next);
  const { error } = await requireSupabase().auth.signInWithOAuth({ provider, options: { redirectTo: back.toString() } });
  if (error) throw error;
}
