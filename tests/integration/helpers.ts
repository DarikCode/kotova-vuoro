/** Shared setup for the integration tests (local Supabase stack). */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { DEMO_PASSWORD } from "@/lib/demoAccounts";
import { connectLive, type LiveConnection, type LiveStatus } from "@/lib/remote/live";
import { createRemoteStore, type RemoteStore } from "@/lib/remote/remoteStore";

export const URL = "http://127.0.0.1:54321";
// The local stack's key (not a secret). CI passes the one `supabase status` reports.
export const KEY =
  process.env.SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";

export const reachable = await fetch(`${URL}/auth/v1/health`, { headers: { apikey: KEY } })
  .then((r) => r.ok)
  .catch(() => false);

export async function clientFor(email: string): Promise<SupabaseClient> {
  const c = createClient(URL, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await c.auth.signInWithPassword({ email, password: DEMO_PASSWORD });
  if (error) throw error;
  return c;
}

export async function until(check: () => boolean, what: string, ms = 8000): Promise<void> {
  const end = Date.now() + ms;
  while (!check()) {
    if (Date.now() > end) throw new Error(`timed out waiting for: ${what}`);
    await new Promise((r) => setTimeout(r, 50));
  }
}

/** A signed-in screen: a store kept up to date by Realtime, like the app. */
export async function openScreen(client: SupabaseClient): Promise<{ store: RemoteStore; live: LiveConnection }> {
  const store = createRemoteStore(client);
  await store.load();
  let status: LiveStatus = "off";
  const live = connectLive(client, { onChange: () => void store.load(), onStatus: (s) => (status = s) });
  await until(() => status === "live", "realtime subscription");
  return { store, live };
}
