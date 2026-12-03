/**
 * Worked hours from check-ins, per cleaner and per visit, and the CSV files
 * payroll takes in. Pure functions: the reports page feeds them visits.
 */
import type { Lang } from "@/i18n/format";
import { formatClock, localDate } from "@/lib/datetime";
import { formatHours } from "@/lib/planning";

export interface HoursVisit {
  id: string;
  onDate: string;
  startsAt: Date;
  endsAt: Date;
  durationMin: number;
  cleanerId: string | null;
  status: "planned" | "cancelled";
  checkedInAt: Date | null;
  checkedOutAt: Date | null;
  customerName: string;
  address: string;
  timesFixedReason: string | null;
}

/**
 * done: checked in and out. open: checked in, not out, and the visit is over.
 * missed: over without a check-in. active: going on now. upcoming: not yet.
 */
export type VisitState = "done" | "open" | "missed" | "active" | "upcoming";

export function visitState(v: HoursVisit, now: Date): VisitState {
  if (v.checkedInAt && v.checkedOutAt) return "done";
  const over = v.endsAt.getTime() <= now.getTime();
  if (v.checkedInAt) return over ? "open" : "active";
  if (over) return "missed";
  return v.startsAt.getTime() <= now.getTime() ? "active" : "upcoming";
}

/** Whole minutes from check-in to check-out, or null while either is missing. */
export function workedMinutes(v: HoursVisit): number | null {
  if (!v.checkedInAt || !v.checkedOutAt) return null;
  return Math.max(0, Math.round((v.checkedOutAt.getTime() - v.checkedInAt.getTime()) / 60000));
}

/** States the office has to look at before the hours go to payroll. */
export const needsFixing = (s: VisitState) => s === "open" || s === "missed";

export interface CleanerHours {
  cleanerId: string;
  /** Planned (not cancelled) visits in the period. */
  visits: number;
  done: number;
  plannedMin: number;
  workedMin: number;
  /** Planned minutes of the visits that are done, to compare with workedMin. */
  donePlannedMin: number;
  toFix: number;
}

/** Hours per cleaner for visits that have a cleaner and are not cancelled, sorted by name. */
export function summarize(visits: HoursVisit[], now: Date, nameOf: (id: string) => string): CleanerHours[] {
  const by = new Map<string, CleanerHours>();
  for (const v of visits) {
    if (v.status !== "planned" || !v.cleanerId) continue;
    let s = by.get(v.cleanerId);
    if (!s) {
      s = { cleanerId: v.cleanerId, visits: 0, done: 0, plannedMin: 0, workedMin: 0, donePlannedMin: 0, toFix: 0 };
      by.set(v.cleanerId, s);
    }
    const state = visitState(v, now);
    s.visits += 1;
    s.plannedMin += v.durationMin;
    if (state === "done") {
      s.done += 1;
      s.workedMin += workedMinutes(v) ?? 0;
      s.donePlannedMin += v.durationMin;
    }
    if (needsFixing(state)) s.toFix += 1;
  }
  return [...by.values()].sort((a, b) => nameOf(a.cleanerId).localeCompare(nameOf(b.cleanerId), "fi"));
}

export function totals(rows: CleanerHours[]) {
  return rows.reduce(
    (t, r) => ({
      visits: t.visits + r.visits,
      done: t.done + r.done,
      plannedMin: t.plannedMin + r.plannedMin,
      workedMin: t.workedMin + r.workedMin,
      toFix: t.toFix + r.toFix,
    }),
    { visits: 0, done: 0, plannedMin: 0, workedMin: 0, toFix: 0 },
  );
}

// ------------------------------------------------------------------ CSV

/**
 * A CSV file that opens straight in Excel with Finnish settings: semicolons
 * between fields, CRLF line ends and a UTF-8 byte order mark (for ä and ö).
 */
export function toCsv(rows: (string | number | null)[][]): string {
  const cell = (v: string | number | null) => {
    const s = v === null ? "" : String(v);
    return /[";\r\n]/.test(s) || /^\s|\s$/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  return `﻿${rows.map((r) => r.map(cell).join(";")).join("\r\n")}\r\n`;
}

const HEAD = {
  fi: {
    summary: ["Siivooja", "Käyntejä", "Tehty", "Suunnitellut tunnit", "Tehdyt tunnit", "Korjattavaa"],
    visits: ["Päivä", "Siivooja", "Asiakas", "Osoite", "Suunniteltu alku", "Suunniteltu loppu", "Suunnitellut tunnit", "Aloitti", "Lopetti", "Tehdyt tunnit", "Tila", "Korjauksen syy"],
    state: { done: "Tehty", open: "Lopetus puuttuu", missed: "Aloitus puuttuu", active: "Käynnissä", upcoming: "Tulossa" },
  },
  en: {
    summary: ["Cleaner", "Visits", "Done", "Planned hours", "Worked hours", "To fix"],
    visits: ["Date", "Cleaner", "Customer", "Address", "Planned start", "Planned end", "Planned hours", "Checked in", "Checked out", "Worked hours", "Status", "Correction reason"],
    state: { done: "Done", open: "Check-out missing", missed: "Check-in missing", active: "In progress", upcoming: "Upcoming" },
  },
} as const;

export const stateLabel = (s: VisitState, lang: Lang) => HEAD[lang].state[s];

/** One row per cleaner: what payroll needs. Hours as decimals ("7,5" in Finnish). */
export function summaryCsv(rows: CleanerHours[], nameOf: (id: string) => string, lang: Lang): string {
  return toCsv([
    [...HEAD[lang].summary],
    ...rows.map((r) => [nameOf(r.cleanerId), r.visits, r.done, formatHours(r.plannedMin, lang), formatHours(r.workedMin, lang), r.toFix]),
  ]);
}

/** One row per visit, for checking and for payroll systems that want details. */
export function visitsCsv(visits: HoursVisit[], now: Date, nameOf: (id: string) => string, timeZone: string, lang: Lang): string {
  const clock = (d: Date | null) => (d ? formatClock(d, timeZone) : null);
  // A check-out after midnight shows its own date.
  const clockOn = (d: Date | null, day: string) => (d && localDate(d, timeZone) !== day ? `${localDate(d, timeZone)} ${clock(d)}` : clock(d));
  const rows = visits
    .filter((v) => v.status === "planned" && v.cleanerId)
    .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
    .map((v) => {
      const worked = workedMinutes(v);
      return [
        v.onDate,
        nameOf(v.cleanerId!),
        v.customerName,
        v.address,
        clock(v.startsAt),
        clock(v.endsAt),
        formatHours(v.durationMin, lang),
        clockOn(v.checkedInAt, v.onDate),
        clockOn(v.checkedOutAt, v.onDate),
        worked === null ? null : formatHours(worked, lang),
        stateLabel(visitState(v, now), lang),
        v.timesFixedReason,
      ];
    });
  return toCsv([[...HEAD[lang].visits], ...rows]);
}

// ------------------------------------------------------------------ periods

/** First and last day of the month the date falls in. */
export function monthOf(dateIso: string): { from: string; to: string } {
  const [y, m] = dateIso.split("-").map(Number) as [number, number];
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const mm = String(m).padStart(2, "0");
  return { from: `${y}-${mm}-01`, to: `${y}-${mm}-${String(last).padStart(2, "0")}` };
}

/** The month before the one the date falls in. */
export function previousMonth(dateIso: string): { from: string; to: string } {
  const [y, m] = dateIso.split("-").map(Number) as [number, number];
  const prev = m === 1 ? `${y - 1}-12-01` : `${y}-${String(m - 1).padStart(2, "0")}-01`;
  return monthOf(prev);
}

/** Longest period one report covers (a year), so a typo can't load years of visits. */
export const MAX_REPORT_DAYS = 366;
