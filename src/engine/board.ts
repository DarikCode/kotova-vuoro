/**
 * View model for the dispatcher board. Pure functions: they turn DemoData
 * into rows and timeline positions, so the React components stay simple
 * and the layout maths is unit-tested.
 */
import {
  checkInState,
  isAbsent,
  plannedMinutesToday,
  summary,
  uncoveredVisits,
  type CheckInState,
  type Summary,
} from "@/engine/logic";
import { WORKDAY_END_MIN, WORKDAY_START_MIN } from "@/engine/seed";
import { formatTime, visitEnd } from "@/engine/time";
import type { Cleaner, Customer, DemoData, Visit } from "@/engine/types";

export const TIMELINE_START_MIN = WORKDAY_START_MIN;
export const TIMELINE_END_MIN = WORKDAY_END_MIN;
const SPAN = TIMELINE_END_MIN - TIMELINE_START_MIN;

export interface VisitView {
  visit: Visit;
  customer: Customer;
  districtName: string;
  timeRange: string;
  /** Position on the timeline, in % of its width. */
  leftPct: number;
  widthPct: number;
  /** Cleaner who had the visit before (shown on uncovered visits). */
  originalCleanerName?: string;
  /** "in" = the cleaner has checked in (in progress), "out" = done. */
  checkIn: CheckInState;
}

export interface CleanerRow {
  cleaner: Cleaner;
  sick: boolean;
  visits: VisitView[];
  /** This cleaner's visits that are now uncovered: drawn as gaps on their own row. */
  gaps: VisitView[];
  minutesToday: number;
  /** Weekly minutes left after today's planned visits. */
  weekLeftMin: number;
}

export interface BoardModel {
  rows: CleanerRow[];
  uncovered: VisitView[];
  /** Visits taken off today (moved to another day). */
  moved: VisitView[];
  counts: Summary;
  /** Full hours shown on the timeline axis, e.g. [420, 480, ...]. */
  hours: number[];
}

export function timelinePosition(startMin: number, durationMin: number): { leftPct: number; widthPct: number } {
  const start = Math.max(startMin, TIMELINE_START_MIN);
  const end = Math.min(startMin + durationMin, TIMELINE_END_MIN);
  const round = (n: number) => Math.round(n * 100) / 100;
  return {
    leftPct: round(((start - TIMELINE_START_MIN) / SPAN) * 100),
    widthPct: round((Math.max(0, end - start) / SPAN) * 100),
  };
}

export function visitView(data: DemoData, visit: Visit): VisitView {
  const customer = data.customers.find((c) => c.id === visit.customerId);
  if (!customer) throw new Error(`unknown customer ${visit.customerId}`);
  const original = visit.originalCleanerId
    ? data.cleaners.find((c) => c.id === visit.originalCleanerId)
    : undefined;
  return {
    visit,
    customer,
    districtName: data.districts.find((d) => d.id === visit.district)?.name ?? visit.district,
    timeRange: `${formatTime(visit.startMin)}–${formatTime(visitEnd(visit))}`,
    ...timelinePosition(visit.startMin, visit.durationMin),
    checkIn: checkInState(data, visit.id),
    ...(original ? { originalCleanerName: original.name } : {}),
  };
}

/**
 * Rows keep the seed order even when someone falls ill, so the dispatcher's
 * eye finds the same row in the same place; the broken day shows as gaps.
 */
export function buildBoard(data: DemoData): BoardModel {
  const uncovered = uncoveredVisits(data);
  const rows = data.cleaners.map((cleaner): CleanerRow => {
    const visits = data.visits
      .filter((v) => v.cleanerId === cleaner.id)
      .sort((a, b) => a.startMin - b.startMin)
      .map((v) => visitView(data, v));
    const minutesToday = plannedMinutesToday(data, cleaner.id);
    return {
      cleaner,
      sick: isAbsent(data, cleaner.id),
      visits,
      gaps: uncovered.filter((v) => v.originalCleanerId === cleaner.id).map((v) => visitView(data, v)),
      minutesToday,
      weekLeftMin: cleaner.weeklyMaxMin - cleaner.workedThisWeekMin - minutesToday,
    };
  });

  const hours: number[] = [];
  for (let m = TIMELINE_START_MIN; m <= TIMELINE_END_MIN; m += 60) hours.push(m);

  return {
    rows,
    uncovered: uncovered.map((v) => visitView(data, v)),
    moved: data.visits.filter((v) => v.status === "moved").map((v) => visitView(data, v)),
    counts: summary(data),
    hours,
  };
}
