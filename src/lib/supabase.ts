import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { isRemoteMode, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/lib/config";

/**
 * The Supabase client, or null when the app has no connection settings.
 * PKCE flow: the sign-in link returns with ?code=..., which the client
 * exchanges for a session as soon as the callback page loads.
 */
export const supabase: SupabaseClient | null = isRemoteMode()
  ? createClient(SUPABASE_URL!, SUPABASE_PUBLISHABLE_KEY!, {
      auth: {
        flowType: "pkce",
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey: "vuorokone:auth",
      },
    })
  : null;

export function requireSupabase(): SupabaseClient {
  if (!supabase) throw new Error("Supabase is not configured");
  return supabase;
}
