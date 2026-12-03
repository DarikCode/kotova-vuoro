/**
 * Turns errors from Supabase into a message key the UI can translate.
 * Database functions raise short codes (see the foundation migration);
 * everything unknown becomes a generic message, never raw technical text.
 */
export const ERROR_CODES = [
  "not_allowed",
  "not_found",
  "not_open",
  "already_member",
  "already_invited",
  "invalid_roles",
  "last_owner",
  "invalid_time_zone",
  "invalid_input",
  "duplicate",
  "not_a_cleaner",
  "rule_broken",
  "reason_required",
  "offer_closed",
  "not_today",
  "not_checked_in",
  "not_invited",
  "invalid_credentials",
  "weak_password",
  "same_password",
  "unknown_passkey",
  "passkey_cancelled",
  "rate_limited",
  "network",
  "unknown",
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

interface ErrorLike {
  message?: unknown;
  status?: unknown;
  code?: unknown;
}

export function errorCode(error: unknown): ErrorCode {
  if (!error || typeof error !== "object") return "unknown";
  const e = error as ErrorLike;
  const message = typeof e.message === "string" ? e.message : "";
  if ((ERROR_CODES as readonly string[]).includes(message)) return message as ErrorCode;
  if (e.code === "23505") return "duplicate";
  if (e.code === "23514" || e.code === "22P02") return "invalid_input";
  if (e.status === 403 && /not been invited/i.test(message)) return "not_invited";
  if (e.code === "invalid_credentials" || /invalid login credentials/i.test(message)) return "invalid_credentials";
  if (e.code === "weak_password") return "weak_password";
  if (e.code === "same_password") return "same_password";
  if (e.status === 429 || e.code === "over_email_send_rate_limit" || /rate limit/i.test(message)) return "rate_limited";
  if (/failed to fetch|networkerror|load failed/i.test(message)) return "network";
  return "unknown";
}
