import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { isRemoteMode, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/lib/config";

/** The Supabase client, or null in local mode. */
export const supabase: SupabaseClient | null = isRemoteMode()
  ? createClient(SUPABASE_URL!, SUPABASE_PUBLISHABLE_KEY!, {
      auth: { persistSession: true, autoRefreshToken: true, storageKey: "vuorokone:auth" },
    })
  : null;
