/**
 * Supabase connection settings. Both values are public by design (they ship
 * in the browser bundle); row-level security in the database protects data.
 */
export const SUPABASE_URL: string | undefined = import.meta.env.VITE_SUPABASE_URL || undefined;
/** Adobe Fonts web project ID for Proxima Nova, e.g. "abc1def". Unset: the system font. */
export const ADOBE_FONTS_PROJECT: string | undefined = import.meta.env.VITE_ADOBE_FONTS_PROJECT || undefined;
export const SUPABASE_PUBLISHABLE_KEY: string | undefined = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || undefined;

export const isRemoteMode = (): boolean => Boolean(SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY);

/** True when running against the local development stack (shows the test-inbox link). */
export const isLocalStack = (): boolean => /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?/.test(SUPABASE_URL ?? "");

/** Local test inbox that catches every email the local stack "sends". */
export const LOCAL_INBOX_URL = "http://127.0.0.1:55324";
