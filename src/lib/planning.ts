/**
 * Small conversions between what people type in planning forms and what the
 * database stores: clock times as minutes from midnight, hours as minutes.
 */

/** "07:30" / "7.30" / "730" -> 450; anything else -> null. */
export function parseClock(text: string): number | null {
  const m = /^\s*(\d{1,2})(?:[:.]?(\d{2}))?\s*$/.exec(text);
  if (!m) return null;
  const h = Number(m[1]);
  const min = m[2] === undefined ? 0 : Number(m[2]);
  if (h > 24 || min > 59 || (h === 24 && min > 0)) return null;
  return h * 60 + min;
}

/** 450 -> "07:30", 1440 -> "24:00". */
export function formatClock(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** "37,5" / "37.5" / "37" -> minutes (2250); empty -> null; nonsense -> NaN. */
export function parseHours(text: string): number | null {
  const t = text.trim().replace(",", ".");
  if (t === "") return null;
  if (!/^\d+(\.\d+)?$/.test(t)) return Number.NaN;
  return Math.round(Number(t) * 60);
}

/** 2250 -> "37,5" in Finnish, "37.5" in English; whole hours without decimals. */
export function formatHours(minutes: number, lang: "fi" | "en"): string {
  const s = String(Math.round((minutes / 60) * 100) / 100);
  return lang === "fi" ? s.replace(".", ",") : s;
}

/** Durations offered when planning a visit, in minutes (15 min to 8 h). */
export const DURATION_CHOICES: number[] = Array.from({ length: 32 }, (_, i) => (i + 1) * 15);

export interface WindowCheck {
  start: number | null;
  end: number | null;
  error: "start" | "end" | "order" | null;
}

/** A start window is optional; if given, both ends are needed and must be in order. */
export function checkWindow(startText: string, endText: string): WindowCheck {
  if (!startText.trim() && !endText.trim()) return { start: null, end: null, error: null };
  const start = parseClock(startText);
  const end = parseClock(endText);
  if (start === null || start >= 1440) return { start, end, error: "start" };
  if (end === null || end === 0) return { start, end, error: "end" };
  if (end <= start) return { start, end, error: "order" };
  return { start, end, error: null };
}
