/**
 * Signed-in user and role (Supabase mode only). In local mode everyone is
 * treated as a dispatcher and there is no login.
 */
import { useSyncExternalStore } from "react";
import { remoteStore } from "@/app/appStore";
import { startLive, stopLive } from "@/app/live";
import type { Role } from "@/lib/demoAccounts";
import { supabase } from "@/lib/remote/client";

export interface Profile {
  role: Role;
  displayName: string;
  cleanerId: string | null;
}

export type Session =
  | { status: "local" }
  | { status: "loading" }
  | { status: "signedOut" }
  | { status: "signedIn"; profile: Profile };

let session: Session = supabase ? { status: "loading" } : { status: "local" };
const listeners = new Set<() => void>();
const set = (s: Session) => {
  session = s;
  for (const l of listeners) l();
};

async function loadProfile(userId: string): Promise<void> {
  if (!supabase) return;
  const { data, error } = await supabase.from("profiles").select("role, display_name, cleaner_id").eq("id", userId).single();
  if (error || !data) {
    set({ status: "signedOut" });
    return;
  }
  set({ status: "signedIn", profile: { role: data.role as Role, displayName: data.display_name, cleanerId: data.cleaner_id } });
  await remoteStore?.load();
  startLive();
}

if (supabase) {
  supabase.auth.onAuthStateChange((event, s) => {
    if (!s?.user) {
      void stopLive();
      remoteStore?.clear();
      set({ status: "signedOut" });
    }
    // Defer: Supabase recommends not awaiting other calls inside this callback.
    else if (event === "INITIAL_SESSION" || event === "SIGNED_IN") setTimeout(() => void loadProfile(s.user.id), 0);
  });
}

export async function signIn(email: string, password: string): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  return !error;
}

export async function signOut(): Promise<void> {
  await supabase?.auth.signOut();
}

export function useSession(): Session {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => session,
    () => session,
  );
}

/** Staff (dispatcher or supervisor), or local mode where there are no roles. */
export function isStaff(s: Session): boolean {
  return s.status === "local" || (s.status === "signedIn" && s.profile.role !== "cleaner");
}
