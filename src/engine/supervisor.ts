/**
 * View model for the supervisor: what needs a decision, and today's figures.
 * Pure functions, unit-tested.
 */
import { visitView, type VisitView } from "@/engine/board";
import { checkRules, getCleaner, plannedMinutesToday, summary, type Violation } from "@/engine/logic";
import type { Cleaner, DemoData, Visit } from "@/engine/types";

export interface ReviewItem {
  view: VisitView;
  cleaner: Cleaner;
  /** "override": assigned against a soft rule; "started": was in progress when its cleaner fell ill. */
  kind: "override" | "started";
  reason?: string;
  /** The rules the override breaks (recomputed, so it is always current). */
  violations: Violation[];
}

/** Visits waiting for the supervisor's approval (status "warning"), earliest first. */
export function reviewQueue(data: DemoData): ReviewItem[] {
  return data.visits
    .filter((v) => v.status === "warning" && v.cleanerId)
    .sort((a, b) => a.startMin - b.startMin)
    .map((v): ReviewItem => {
      const cleaner = getCleaner(data, v.cleanerId!);
      const started = v.note === "started";
      return {
        view: visitView(data, v),
        cleaner,
        kind: started ? "started" : "override",
        ...(v.overrideReason ? { reason: v.overrideReason } : {}),
        violations: started ? [] : checkRules(data, v, cleaner.id).violations,
      };
    });
}

const byStart = (a: Visit, b: Visit) => a.startMin - b.startMin || a.id.localeCompare(b.id);

export function escalatedVisits(data: DemoData): VisitView[] {
  return data.visits.filter((v) => v.status === "escalated").sort(byStart).map((v) => visitView(data, v));
}

/** Taken off today's plan: moved to another day, outside substitute, cancelled. */
export function resolvedOtherwise(data: DemoData): VisitView[] {
  return data.visits
    .filter((v) => v.status === "moved" || v.status === "external" || v.status === "cancelled")
    .sort(byStart)
    .map((v) => visitView(data, v));
}

export interface Figures {
  uncovered: number;
  /** Minutes over the weekly contract limit, summed over all cleaners (after today's plan). */
  overtimeMin: number;
  /** Visits given against a soft rule today (approved or not). */
  overrides: number;
  /** Of those, still waiting for the supervisor (incl. visits flagged as started). */
  pending: number;
  /**
   * Average real minutes from a cleaner's sick report to each of her visits
   * being covered again. Null when there is nothing to measure (or in local
   * mode, which has no real timestamps).
   */
  avgCoverMin: number | null;
}

export function figures(data: DemoData): Figures {
  const overtimeMin = data.cleaners.reduce((sum, c) => {
    const week = c.workedThisWeekMin + plannedMinutesToday(data, c.id);
    return sum + Math.max(0, week - c.weeklyMaxMin);
  }, 0);

  // Log is newest first; the earliest sick report per cleaner is the start.
  const sickAt = new Map<string, number>();
  for (const l of [...data.log].reverse()) {
    if (l.type === "sick" && l.cleanerId && l.createdAt && !sickAt.has(l.cleanerId)) sickAt.set(l.cleanerId, Date.parse(l.createdAt));
  }
  const durations: number[] = [];
  for (const l of data.log) {
    if (!["assign", "assign_override", "offer_accepted"].includes(l.type) || !l.visitId || !l.createdAt) continue;
    const from = data.visits.find((v) => v.id === l.visitId)?.originalCleanerId;
    const start = from ? sickAt.get(from) : undefined;
    if (start !== undefined) durations.push((Date.parse(l.createdAt) - start) / 60_000);
  }

  return {
    uncovered: summary(data).uncovered,
    overtimeMin,
    overrides: data.visits.filter((v) => v.overrideReason).length,
    pending: data.visits.filter((v) => v.status === "warning").length,
    avgCoverMin: durations.length > 0 ? durations.reduce((a, b) => a + b, 0) / durations.length : null,
  };
}
