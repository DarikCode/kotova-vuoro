/**
 * Supabase connection settings. Both values are public by design (they ship
 * in the browser bundle); row-level security in the database protects data.
 * Without them the app runs in local mode: browser storage, no login.
 */
export const SUPABASE_URL: string | undefined = import.meta.env.VITE_SUPABASE_URL || undefined;
export const SUPABASE_PUBLISHABLE_KEY: string | undefined = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || undefined;

export const isRemoteMode = (): boolean => Boolean(SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY);
