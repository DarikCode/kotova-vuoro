/**
 * The numbers and shapes behind the hours chart on the reports page. Pure
 * functions, so they are tested without a browser.
 */
import { visitState, workedMinutes, type HoursVisit } from "@/lib/hours";
import { addDays } from "@/lib/datetime";
import { daysBetween } from "@/lib/recurrence";

export interface ChartDay {
  date: string;
  /** Minutes worked on visits done that day (checked in and out). */
  workedMin: number;
  /** Minutes planned for the day. */
  plannedMin: number;
  /** Running totals from the first day. */
  workedSoFar: number;
  plannedSoFar: number;
}

/**
 * One entry per day from `from` to `to`, counting the same visits as the
 * table: planned (not cancelled) and with a cleaner.
 */
export function chartDays(visits: HoursVisit[], from: string, to: string, now: Date): ChartDay[] {
  const n = daysBetween(from, to) + 1;
  if (n <= 0) return [];
  const worked = new Map<string, number>();
  const planned = new Map<string, number>();
  for (const v of visits) {
    if (v.status !== "planned" || !v.cleanerId) continue;
    planned.set(v.onDate, (planned.get(v.onDate) ?? 0) + v.durationMin);
    if (visitState(v, now) === "done") worked.set(v.onDate, (worked.get(v.onDate) ?? 0) + (workedMinutes(v) ?? 0));
  }
  const days: ChartDay[] = [];
  let workedSoFar = 0;
  let plannedSoFar = 0;
  for (let i = 0; i < n; i++) {
    const date = addDays(from, i);
    const w = worked.get(date) ?? 0;
    const p = planned.get(date) ?? 0;
    workedSoFar += w;
    plannedSoFar += p;
    days.push({ date, workedMin: w, plannedMin: p, workedSoFar, plannedSoFar });
  }
  return days;
}

/**
 * A round top for the scale, in minutes: 1, 2 or 5 times a power of ten
 * hours, at least one hour.
 */
export function niceMax(minutes: number): number {
  const hours = Math.max(1, minutes / 60);
  const power = 10 ** Math.floor(Math.log10(hours));
  const step = [1, 2, 5, 10].find((s) => s * power >= hours)!;
  return step * power * 60;
}

/**
 * A smooth line through the points that never swings above or below its
 * neighbours (monotone cubic, Fritsch–Carlson), as an SVG path.
 */
export function smoothPath(points: [x: number, y: number][]): string {
  const n = points.length;
  if (n === 0) return "";
  const f = (v: number) => Math.round(v * 100) / 100;
  if (n === 1) return `M${f(points[0]![0])},${f(points[0]![1])}`;
  const dx: number[] = [];
  const slope: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(points[i + 1]![0] - points[i]![0]);
    slope.push((points[i + 1]![1] - points[i]![1]) / dx[i]!);
  }
  const tangent: number[] = [slope[0]!];
  for (let i = 1; i < n - 1; i++) {
    const a = slope[i - 1]!;
    const b = slope[i]!;
    // A turning point or a flat part stays flat; otherwise a weighted harmonic mean.
    tangent.push(a * b <= 0 ? 0 : (3 * (dx[i - 1]! + dx[i]!)) / ((2 * dx[i]! + dx[i - 1]!) / a + (dx[i]! + 2 * dx[i - 1]!) / b));
  }
  tangent.push(slope[n - 2]!);
  let d = `M${f(points[0]![0])},${f(points[0]![1])}`;
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = points[i]!;
    const [x1, y1] = points[i + 1]!;
    const h = dx[i]! / 3;
    d += `C${f(x0 + h)},${f(y0 + h * tangent[i]!)},${f(x1 - h)},${f(y1 - h * tangent[i + 1]!)},${f(x1)},${f(y1)}`;
  }
  return d;
}

/** Indexes of about `count` evenly spread days to label under the chart, always the first and the last. */
export function labelIndexes(days: number, count: number): number[] {
  if (days <= 0) return [];
  if (days <= count) return Array.from({ length: days }, (_, i) => i);
  const out = new Set<number>();
  for (let k = 0; k < count; k++) out.add(Math.round((k * (days - 1)) / (count - 1)));
  return [...out];
}
