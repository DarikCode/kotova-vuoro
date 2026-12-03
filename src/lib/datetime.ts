/**
 * Real dates in the company's time zone. Instants are stored in UTC; a
 * "day" always means a calendar day in the company's zone, so a shift on the
 * night daylight saving changes still lands on the right date.
 * Uses only the browser's built-in Intl, no extra library.
 */
import type { Lang } from "@/i18n/format";

const partsCache = new Map<string, Intl.DateTimeFormat>();
function partsFormatter(timeZone: string): Intl.DateTimeFormat {
  let f = partsCache.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    partsCache.set(timeZone, f);
  }
  return f;
}

export function isValidTimeZone(timeZone: string): boolean {
  try {
    partsFormatter(timeZone);
    return true;
  } catch {
    return false;
  }
}

/** Wall-clock fields of an instant in a zone. */
export function zonedParts(instant: Date, timeZone: string) {
  const p = Object.fromEntries(partsFormatter(timeZone).formatToParts(instant).map((x) => [x.type, x.value]));
  return {
    year: Number(p.year),
    month: Number(p.month),
    day: Number(p.day),
    hour: Number(p.hour),
    minute: Number(p.minute),
    second: Number(p.second),
  };
}

/** Minutes the zone is ahead of UTC at that instant (Helsinki: 120 in winter, 180 in summer). */
export function offsetMinutes(instant: Date, timeZone: string): number {
  const z = zonedParts(instant, timeZone);
  const asUtc = Date.UTC(z.year, z.month - 1, z.day, z.hour, z.minute, z.second);
  return Math.round((asUtc - Math.floor(instant.getTime() / 1000) * 1000) / 60000);
}

/** "2026-12-01" for the calendar day the instant falls on in the zone. */
export function localDate(instant: Date, timeZone: string): string {
  const z = zonedParts(instant, timeZone);
  return `${z.year}-${String(z.month).padStart(2, "0")}-${String(z.day).padStart(2, "0")}`;
}

function parseDate(iso: string): [number, number, number] {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) throw new Error(`not a date: ${iso}`);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

/** The UTC instant of a wall-clock time on a calendar day in the zone. */
export function zonedTime(dateIso: string, minutesFromMidnight: number, timeZone: string): Date {
  const [y, m, d] = parseDate(dateIso);
  const wall = Date.UTC(y, m - 1, d) + minutesFromMidnight * 60000;
  // Two passes settle the offset, also right after a daylight-saving jump.
  let guess = wall - offsetMinutes(new Date(wall), timeZone) * 60000;
  guess = wall - offsetMinutes(new Date(guess), timeZone) * 60000;
  return new Date(guess);
}

/** Start (inclusive) and end (exclusive) of a calendar day in the zone. 23 or 25 hours on DST days. */
export function dayBounds(dateIso: string, timeZone: string): { start: Date; end: Date } {
  return { start: zonedTime(dateIso, 0, timeZone), end: zonedTime(addDays(dateIso, 1), 0, timeZone) };
}

export function addDays(dateIso: string, days: number): string {
  const [y, m, d] = parseDate(dateIso);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** ISO 8601 week number (weeks start on Monday; week 1 holds the first Thursday). */
export function isoWeek(dateIso: string): number {
  const [y, m, d] = parseDate(dateIso);
  const date = new Date(Date.UTC(y, m - 1, d));
  const weekday = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - weekday);
  const yearStart = Date.UTC(date.getUTCFullYear(), 0, 1);
  return Math.ceil(((date.getTime() - yearStart) / 86400000 + 1) / 7);
}

/** "tiistai 1. joulukuuta" / "Tuesday 1 December" */
export function formatDayLong(dateIso: string, lang: Lang): string {
  const [y, m, d] = parseDate(dateIso);
  const date = new Date(Date.UTC(y, m - 1, d, 12));
  return new Intl.DateTimeFormat(lang === "fi" ? "fi-FI" : "en-GB", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(date);
}

/** "07:45" in the zone, 24-hour clock in both languages. */
export function formatClock(instant: Date, timeZone: string): string {
  const z = zonedParts(instant, timeZone);
  return `${String(z.hour).padStart(2, "0")}:${String(z.minute).padStart(2, "0")}`;
}

/** "1.12.2026 klo 07:45" / "1 Dec 2026, 07:45" */
export function formatDateTime(instant: Date, timeZone: string, lang: Lang): string {
  const [y, m, d] = parseDate(localDate(instant, timeZone));
  const clock = formatClock(instant, timeZone);
  if (lang === "fi") return `${d}.${m}.${y} klo ${clock}`;
  const month = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, d, 12)));
  return `${d} ${month} ${y}, ${clock}`;
}

/** "ti 8.12." / "Tue 8 Dec" */
export function formatDayShort(dateIso: string, lang: Lang): string {
  const [y, m, d] = parseDate(dateIso);
  const date = new Date(Date.UTC(y, m - 1, d, 12));
  if (lang === "fi") {
    const wd = new Intl.DateTimeFormat("fi-FI", { timeZone: "UTC", weekday: "short" }).format(date);
    return `${wd} ${d}.${m}.`;
  }
  return new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }).format(date).replace(",", "");
}

/** "1.12.2026" / "1 Dec 2026" */
export function formatDate(dateIso: string, lang: Lang): string {
  const [y, m, d] = parseDate(dateIso);
  if (lang === "fi") return `${d}.${m}.${y}`;
  const month = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, d, 12)));
  return `${d} ${month} ${y}`;
}

/** ISO weekday (1 = Monday) as "ma"/"maanantai" or "Mon"/"Monday". */
export function weekdayName(weekday: number, lang: Lang, width: "short" | "long"): string {
  // 30 November 2026 is a Monday.
  const date = new Date(Date.UTC(2026, 10, 29 + weekday, 12));
  return new Intl.DateTimeFormat(lang === "fi" ? "fi-FI" : "en-GB", { timeZone: "UTC", weekday: width }).format(date);
}

/** The pieces of a calendar tile: { weekday: "pe", day: 4 } / { weekday: "Fri", day: 4 }. */
export function dayTile(dateIso: string, lang: Lang): { weekday: string; day: number } {
  const [y, m, d] = parseDate(dateIso);
  const weekday = new Intl.DateTimeFormat(lang === "fi" ? "fi-FI" : "en-GB", { timeZone: "UTC", weekday: "short" }).format(new Date(Date.UTC(y, m - 1, d, 12)));
  return { weekday, day: d };
}
