/**
 * Phone numbers as people type them ("040 123 4567", "+358 40 1234567",
 * "00358401234567") in the international form the database keeps
 * ("+358401234567"). Numbers starting with a single 0 are Finnish.
 */
export function normalizePhone(input: string, countryCode = "358"): string | null {
  let s = input.trim().replace(/[\s\-().]/g, "");
  if (s.startsWith("00")) s = `+${s.slice(2)}`;
  else if (/^0\d/.test(s)) s = `+${countryCode}${s.slice(1)}`;
  else if (/^[1-9]/.test(s) && s.startsWith(countryCode) && s.length > 9) s = `+${s}`;
  return /^\+[1-9]\d{6,14}$/.test(s) ? s : null;
}

/** "+358401234567" -> "+358 40 123 4567" for Finnish mobile numbers; others as they are. */
export function formatPhone(e164: string): string {
  const m = /^\+358(\d{2})(\d{3})(\d{3,5})$/.exec(e164);
  return m ? `+358 ${m[1]} ${m[2]} ${m[3]}` : e164;
}
