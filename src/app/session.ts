/**
 * Who is signed in, which companies they belong to and with which roles.
 * On every sign-in the person's open invitations are accepted first, so a
 * newly invited person lands straight in their company.
 */
import { useSyncExternalStore } from "react";
import type { Lang } from "@/i18n/format";
import { isRole, sortRoles, type Role } from "@/lib/roles";
import { supabase } from "@/lib/supabase";

export interface Company {
  id: string;
  name: string;
  timeZone: string;
  locale: Lang;
}

export interface Profile {
  id: string;
  email: string;
  displayName: string;
  locale: Lang;
}

export interface Membership {
  company: Company;
  roles: Role[];
}

export type Session =
  | { status: "unconfigured" }
  | { status: "loading" }
  | { status: "signedOut" }
  | { status: "noAccess"; email: string }
  | { status: "ready"; profile: Profile; memberships: Membership[]; current: Membership };

const COMPANY_KEY = "vuorokone:company";
export const SET_PASSWORD_PATH = "/set-password";
const asLang = (v: unknown): Lang => (v === "en" ? "en" : "fi");

let session: Session = supabase ? { status: "loading" } : { status: "unconfigured" };
const listeners = new Set<() => void>();
function set(next: Session) {
  session = next;
  for (const l of listeners) l();
}

function savedCompany(): string | null {
  try {
    return window.localStorage.getItem(COMPANY_KEY);
  } catch {
    return null;
  }
}

// One load at a time per person: Supabase reports a fresh sign-in as several
// events in a row, and they must not race each other.
let inFlight: { userId: string; promise: Promise<void> } | null = null;

function load(userId: string, email: string): Promise<void> {
  if (inFlight?.userId === userId) return inFlight.promise;
  const promise = doLoad(userId, email).finally(() => {
    if (inFlight?.promise === promise) inFlight = null;
  });
  inFlight = { userId, promise };
  return promise;
}

async function doLoad(userId: string, email: string): Promise<void> {
  if (!supabase) return;
  // Joining is best-effort: an expired invitation simply leaves nothing to accept.
  await supabase.rpc("accept_invitations");

  const [{ data: profile }, { data: rows, error }] = await Promise.all([
    supabase.from("profiles").select("id, email, display_name, locale").eq("id", userId).maybeSingle(),
    supabase.from("memberships").select("roles, companies(id, name, time_zone, locale)").eq("user_id", userId),
  ]);

  const memberships: Membership[] = (error ? [] : (rows ?? []))
    .map((r) => {
      const c = (Array.isArray(r.companies) ? r.companies[0] : r.companies) as
        | { id: string; name: string; time_zone: string; locale: string }
        | null;
      if (!c) return null;
      return {
        company: { id: c.id, name: c.name, timeZone: c.time_zone, locale: asLang(c.locale) },
        roles: sortRoles((r.roles as string[]).filter(isRole)),
      };
    })
    .filter((m): m is Membership => m !== null)
    .sort((a, b) => a.company.name.localeCompare(b.company.name));

  if (!profile || memberships.length === 0) {
    set({ status: "noAccess", email });
    return;
  }
  const wanted = savedCompany();
  const current = memberships.find((m) => m.company.id === wanted) ?? memberships[0]!;
  set({
    status: "ready",
    profile: { id: profile.id, email: profile.email, displayName: profile.display_name, locale: asLang(profile.locale) },
    memberships,
    current,
  });
}

if (supabase) {
  supabase.auth.onAuthStateChange((event, s) => {
    if (!s?.user) {
      set({ status: "signedOut" });
      return;
    }
    // Supabase advises not to call other Supabase functions inside this callback.
    // A password-reset link signs the person in with PASSWORD_RECOVERY.
    if (event === "INITIAL_SESSION" || event === "SIGNED_IN" || event === "PASSWORD_RECOVERY") {
      const { id, email } = s.user;
      setTimeout(() => void load(id, email ?? ""), 0);
    }
  });
}

/** Reloads profile and memberships, e.g. after editing the company or one's own name. */
export async function reloadSession(): Promise<void> {
  const { data } = (await supabase?.auth.getUser()) ?? { data: { user: null } };
  if (data.user) await load(data.user.id, data.user.email ?? "");
}

export async function sendSignInLink(email: string): Promise<{ error: unknown }> {
  if (!supabase) return { error: new Error("not configured") };
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: `${window.location.origin}/auth/callback`, shouldCreateUser: true },
  });
  return { error };
}

export async function signInWithPassword(email: string, password: string): Promise<{ error: unknown }> {
  if (!supabase) return { error: new Error("not configured") };
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  return { error };
}

/**
 * Emails a link that signs the person in and opens the page for choosing a
 * new password. Supabase answers the same whether or not the address has an
 * account, so nobody can use this to find out who works here.
 */
export async function sendPasswordReset(email: string): Promise<{ error: unknown }> {
  if (!supabase) return { error: new Error("not configured") };
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(SET_PASSWORD_PATH)}`,
  });
  return { error };
}

/** Sets or changes the signed-in person's password. */
export async function setPassword(password: string): Promise<{ error: unknown }> {
  if (!supabase) return { error: new Error("not configured") };
  const { error } = await supabase.auth.updateUser({ password });
  return { error };
}

export async function signOut(): Promise<void> {
  await supabase?.auth.signOut();
}

export function switchCompany(companyId: string): void {
  if (session.status !== "ready") return;
  const next = session.memberships.find((m) => m.company.id === companyId);
  if (!next) return;
  try {
    window.localStorage.setItem(COMPANY_KEY, companyId);
  } catch {
    // the switch still works for this tab
  }
  set({ ...session, current: next });
}

export function getSession(): Session {
  return session;
}

export function useSession(): Session {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => session,
    () => session,
  );
}

/** The ready session; only call inside routes that require one. */
export function useReadySession(): Extract<Session, { status: "ready" }> {
  const s = useSession();
  if (s.status !== "ready") throw new Error("session not ready");
  return s;
}
