/**
 * Recurring visit patterns. Dates are calendar dates ("2026-12-08") in the
 * company's time zone; weekdays are ISO numbers (1 = Monday … 7 = Sunday).
 * The database applies the same rule (private.occurs_on); tests keep the
 * two in step.
 */

export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type Nth = 1 | 2 | 3 | 4 | -1;

export type Recurrence =
  /** Every `intervalWeeks` weeks on the given weekdays, counted from the start date's week. */
  | { kind: "weekly"; intervalWeeks: number; weekdays: Weekday[] }
  /** The nth (or last, -1) given weekday of every month. */
  | { kind: "monthly"; nth: Nth; weekday: Weekday };

export interface Schedule {
  recurrence: Recurrence;
  startsOn: string;
  endsOn: string | null;
}

const DAY = 86_400_000;

function toUtc(iso: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) throw new Error(`not a date: ${iso}`);
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

const fromUtc = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export function weekdayOf(iso: string): Weekday {
  return ((new Date(toUtc(iso)).getUTCDay() + 6) % 7 + 1) as Weekday;
}

/** Monday of the ISO week the date falls in. */
export function mondayOf(iso: string): string {
  return fromUtc(toUtc(iso) - (weekdayOf(iso) - 1) * DAY);
}

export function daysBetween(a: string, b: string): number {
  return Math.round((toUtc(b) - toUtc(a)) / DAY);
}

/** How far ahead visits can be created at once (the database allows the same). */
export const MAX_PLAN_WEEKS = 12;

/**
 * How many weeks, counted from today, "Create visits" must fill so that the
 * week starting on `monday` is covered: never fewer than four, and null when
 * that week is more than MAX_PLAN_WEEKS ahead.
 */
export function weeksToCover(today: string, monday: string): number | null {
  const weeks = Math.max(4, Math.ceil((daysBetween(today, monday) + 7) / 7));
  return weeks > MAX_PLAN_WEEKS ? null : weeks;
}

/** Whether a visit falls on this date. */
export function occursOn(s: Schedule, date: string): boolean {
  toUtc(date); // throws on anything that is not YYYY-MM-DD
  if (date < s.startsOn || (s.endsOn !== null && date > s.endsOn)) return false;
  const r = s.recurrence;
  const wd = weekdayOf(date);
  if (r.kind === "weekly") {
    if (!r.weekdays.includes(wd)) return false;
    const weeks = daysBetween(mondayOf(s.startsOn), mondayOf(date)) / 7;
    return weeks % Math.max(1, r.intervalWeeks) === 0;
  }
  if (wd !== r.weekday) return false;
  const day = Number(date.slice(8, 10));
  if (r.nth === -1) {
    // Last such weekday: a week later is already next month.
    return fromUtc(toUtc(date) + 7 * DAY).slice(5, 7) !== date.slice(5, 7);
  }
  return Math.ceil(day / 7) === r.nth;
}

/** All dates from `from` to `to` (both included) on which a visit falls. */
export function occurrences(s: Schedule, from: string, to: string, limit = 400): string[] {
  const out: string[] = [];
  for (let t = toUtc(from), end = toUtc(to); t <= end && out.length < limit; t += DAY) {
    const d = fromUtc(t);
    if (occursOn(s, d)) out.push(d);
  }
  return out;
}

/** The next `count` dates on or after `from`, looking at most two years ahead. */
export function nextOccurrences(s: Schedule, from: string, count: number): string[] {
  const start = from < s.startsOn ? s.startsOn : from;
  return occurrences(s, start, fromUtc(toUtc(start) + 730 * DAY), count);
}

/** Problems a planner must fix before saving; empty when the pattern is usable. */
export function scheduleProblems(s: Schedule): ("noWeekdays" | "badInterval" | "endBeforeStart")[] {
  const problems: ("noWeekdays" | "badInterval" | "endBeforeStart")[] = [];
  if (s.recurrence.kind === "weekly") {
    if (s.recurrence.weekdays.length === 0) problems.push("noWeekdays");
    if (!Number.isInteger(s.recurrence.intervalWeeks) || s.recurrence.intervalWeeks < 1 || s.recurrence.intervalWeeks > 8) {
      problems.push("badInterval");
    }
  }
  if (s.endsOn !== null && s.endsOn < s.startsOn) problems.push("endBeforeStart");
  return problems;
}
