import { travelKey, type TravelMap } from "@/app/setupData";
import type { Absence, Cleaner, Visit } from "@/app/visits";
import { formatDuration, type Translate } from "@/i18n";
import type { PlanContext, PlanVisit, Problem } from "@/lib/assign";
import { formatClock } from "@/lib/datetime";

export const toPlanVisit = (v: Visit): PlanVisit => ({
  id: v.id,
  siteId: v.siteId,
  onDate: v.onDate,
  start: v.startsAt.getTime(),
  end: v.endsAt.getTime(),
  durationMin: v.durationMin,
  areaId: v.areaId,
  cleanerId: v.cleanerId,
  cancelled: v.status === "cancelled",
  requiredSkillIds: v.requiredSkillIds,
  preferredIds: v.preferredIds,
  blockedIds: v.blockedIds,
});

export function planContext(visits: Visit[], cleaners: Cleaner[], travel: TravelMap | undefined, absences: Absence[] = []): PlanContext {
  return {
    visits: visits.map(toPlanVisit),
    cleaners,
    travel: (a, b) => travel?.get(travelKey(a, b)),
    absences: absences.map((a) => ({ cleanerId: a.userId, from: a.startsOn, to: a.endsOn })),
  };
}

export interface ProblemLookups {
  visitById: Map<string, Visit>;
  skillName: Map<string, string>;
  timeZone: string;
}

/** One line a planner can act on, e.g. "Puuttuu taito: Ikkunat". */
export function problemText(p: Problem, t: Translate, look: ProblemLookups): string {
  switch (p.code) {
    case "SKILL":
      return t("problem.SKILL", { skills: p.missing.map((id) => look.skillName.get(id) ?? "?").join(", ") });
    case "BLOCKED":
      return t("problem.BLOCKED");
    case "EMPLOYMENT":
      return t("problem.EMPLOYMENT");
    case "ABSENT":
      return t("problem.ABSENT");
    case "OVERLAP": {
      const other = look.visitById.get(p.withVisitId);
      return t("problem.OVERLAP", {
        customer: other?.customerName ?? "?",
        time: other ? formatClock(other.startsAt, look.timeZone) : "?",
        travel: p.travelMin,
      });
    }
    case "WEEKLY_LIMIT":
      return t("problem.WEEKLY_LIMIT", { over: formatDuration(p.overByMin) });
    case "DAILY_LIMIT":
      return t("problem.DAILY_LIMIT", { over: formatDuration(p.overByMin) });
    case "DAILY_REST":
      return t("problem.DAILY_REST", { rest: formatDuration(Math.max(0, p.restMin)) });
  }
}
