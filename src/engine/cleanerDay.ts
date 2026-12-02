/**
 * View model for the cleaner's phone app: her own visits today, in order,
 * with what she can do next. Pure, so it is unit-tested like board.ts.
 */
import { visitView, type VisitView } from "@/engine/board";
import { checkInState, isAbsent } from "@/engine/logic";
import type { Absence, Cleaner, DemoData } from "@/engine/types";

export interface CleanerVisit extends VisitView {
  /** Given to her today in place of someone else. */
  isNew: boolean;
  /** Was in progress when she reported sick: the supervisor decides. */
  flagged: boolean;
  /** The one visit that shows the "Start visit" button. */
  canCheckIn: boolean;
  canCheckOut: boolean;
}

export interface CleanerDay {
  cleaner: Cleaner;
  absence: Absence | null;
  visits: CleanerVisit[];
  /** Visits not yet checked out. */
  remaining: number;
}

/** Null when the cleaner isn't in the data (e.g. not visible to this login). */
export function buildCleanerDay(data: DemoData, cleanerId: string): CleanerDay | null {
  const cleaner = data.cleaners.find((c) => c.id === cleanerId);
  if (!cleaner) return null;
  const sick = isAbsent(data, cleanerId);

  const own = data.visits.filter((v) => v.cleanerId === cleanerId).sort((a, b) => a.startMin - b.startMin);
  const states = own.map((v) => checkInState(data, v.id));
  const open = states.includes("in");
  // Next = the earliest visit she hasn't started, if nothing is in progress.
  const nextIndex = sick || open ? -1 : states.indexOf("none");

  const visits = own.map(
    (v, i): CleanerVisit => ({
      ...visitView(data, v),
      isNew: v.originalCleanerId !== undefined && v.originalCleanerId !== cleanerId,
      flagged: v.status === "warning" && v.note === "started",
      canCheckIn: i === nextIndex,
      canCheckOut: states[i] === "in",
    }),
  );

  return {
    cleaner,
    absence: data.absences.find((a) => a.cleanerId === cleanerId) ?? null,
    visits,
    remaining: states.filter((s) => s !== "out").length,
  };
}
