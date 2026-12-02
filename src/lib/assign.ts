/**
 * Rules for giving a visit to a cleaner on the week board, and a ranking of
 * who fits best. Pure functions: the board passes in what it has loaded.
 *
 * Hard rules can never be broken: missing skill, blocked by the customer,
 * not employed that day, away, or a clash with another visit (travel
 * included). The database checks the same rules (private.assignment_problems).
 * Soft rules can be broken with a written reason: weekly and daily limits,
 * and 11 hours of rest between working days (Working Hours Act baseline).
 */
import { addDays } from "@/lib/datetime";
import { mondayOf } from "@/lib/recurrence";

export const DAILY_REST_MIN = 11 * 60;
/** Travel between two different areas when nobody has entered it yet. */
export const DEFAULT_TRAVEL_MIN = 20;
/** Travel this long or longer gives no travel points. */
export const MAX_SCORED_TRAVEL_MIN = 40;
export const WEIGHTS = { travel: 50, familiarity: 25, balance: 25 } as const;
export const MIN_REASON_LENGTH = 5;

const MIN = 60_000;

export interface PlanVisit {
  id: string;
  siteId: string;
  onDate: string;
  /** Epoch milliseconds. */
  start: number;
  end: number;
  durationMin: number;
  areaId: string | null;
  cleanerId: string | null;
  cancelled: boolean;
  requiredSkillIds: string[];
  preferredIds: string[];
  blockedIds: string[];
}

export interface PlanCleaner {
  id: string;
  name: string;
  homeAreaId: string | null;
  skillIds: string[];
  weeklyMaxMin: number;
  dailyMaxMin: number;
  employmentStart: string | null;
  employmentEnd: string | null;
}

export interface PlanContext {
  /** The week's visits and the days next to it (for rest times). */
  visits: PlanVisit[];
  cleaners: PlanCleaner[];
  /** Minutes between two areas, if entered. */
  travel: (from: string, to: string) => number | undefined;
  /** Who is away and when (dates included). */
  absences?: { cleanerId: string; from: string; to: string }[];
}

export type Problem =
  | { code: "SKILL"; hard: true; missing: string[] }
  | { code: "BLOCKED"; hard: true }
  | { code: "EMPLOYMENT"; hard: true }
  | { code: "ABSENT"; hard: true }
  | { code: "OVERLAP"; hard: true; withVisitId: string; travelMin: number }
  | { code: "WEEKLY_LIMIT"; hard: false; overByMin: number }
  | { code: "DAILY_LIMIT"; hard: false; overByMin: number }
  | { code: "DAILY_REST"; hard: false; restMin: number };

export interface Check {
  ok: boolean;
  /** Every problem is soft: allowed with a written reason. */
  overridable: boolean;
  problems: Problem[];
}

export function travelMin(ctx: PlanContext, from: string | null, to: string | null): number {
  if (from === null || to === null) return from === to ? 0 : DEFAULT_TRAVEL_MIN;
  if (from === to) return ctx.travel(from, to) ?? 0;
  return ctx.travel(from, to) ?? DEFAULT_TRAVEL_MIN;
}

export function isAway(ctx: PlanContext, cleanerId: string, date: string): boolean {
  return (ctx.absences ?? []).some((a) => a.cleanerId === cleanerId && date >= a.from && date <= a.to);
}

/** The cleaner's other active visits. */
function othersOf(ctx: PlanContext, cleanerId: string, exceptId: string): PlanVisit[] {
  return ctx.visits.filter((v) => v.cleanerId === cleanerId && v.id !== exceptId && !v.cancelled);
}

const sumMin = (visits: PlanVisit[]) => visits.reduce((s, v) => s + v.durationMin, 0);

/** Planned minutes in the ISO week of `date`, optionally leaving one visit out. */
export function weekMinutes(ctx: PlanContext, cleanerId: string, date: string, exceptId = ""): number {
  const monday = mondayOf(date);
  const sunday = addDays(monday, 6);
  return sumMin(othersOf(ctx, cleanerId, exceptId).filter((v) => v.onDate >= monday && v.onDate <= sunday));
}

export function dayMinutes(ctx: PlanContext, cleanerId: string, date: string, exceptId = ""): number {
  return sumMin(othersOf(ctx, cleanerId, exceptId).filter((v) => v.onDate === date));
}

/** Whether the two visits clash for one person who must also travel between them. */
function clashes(ctx: PlanContext, a: PlanVisit, b: PlanVisit): boolean {
  const [first, second] = a.start <= b.start ? [a, b] : [b, a];
  return second.start - first.end < travelMin(ctx, first.areaId, second.areaId) * MIN;
}

/** Everything that speaks against giving `visit` to `cleanerId`. */
export function checkAssignment(ctx: PlanContext, visit: PlanVisit, cleanerId: string): Check {
  const cleaner = ctx.cleaners.find((c) => c.id === cleanerId);
  const problems: Problem[] = [];
  if (!cleaner) return { ok: false, overridable: false, problems: [{ code: "EMPLOYMENT", hard: true }] };

  const missing = visit.requiredSkillIds.filter((s) => !cleaner.skillIds.includes(s));
  if (missing.length) problems.push({ code: "SKILL", hard: true, missing });
  if (visit.blockedIds.includes(cleanerId)) problems.push({ code: "BLOCKED", hard: true });
  if ((cleaner.employmentStart && visit.onDate < cleaner.employmentStart) || (cleaner.employmentEnd && visit.onDate > cleaner.employmentEnd)) {
    problems.push({ code: "EMPLOYMENT", hard: true });
  }
  if (isAway(ctx, cleanerId, visit.onDate)) problems.push({ code: "ABSENT", hard: true });

  const others = othersOf(ctx, cleanerId, visit.id);
  const clash = others.filter((o) => clashes(ctx, o, visit)).sort((a, b) => a.start - b.start)[0];
  if (clash) {
    const [first, second] = clash.start <= visit.start ? [clash, visit] : [visit, clash];
    problems.push({ code: "OVERLAP", hard: true, withVisitId: clash.id, travelMin: travelMin(ctx, first.areaId, second.areaId) });
  }

  const week = weekMinutes(ctx, cleanerId, visit.onDate, visit.id) + visit.durationMin;
  if (week > cleaner.weeklyMaxMin) problems.push({ code: "WEEKLY_LIMIT", hard: false, overByMin: week - cleaner.weeklyMaxMin });
  const day = dayMinutes(ctx, cleanerId, visit.onDate, visit.id) + visit.durationMin;
  if (day > cleaner.dailyMaxMin) problems.push({ code: "DAILY_LIMIT", hard: false, overByMin: day - cleaner.dailyMaxMin });

  // Rest before this working day and after it, with this visit included.
  const today = [...others.filter((o) => o.onDate === visit.onDate), visit];
  const firstStart = Math.min(...today.map((v) => v.start));
  const lastEnd = Math.max(...today.map((v) => v.end));
  const before = others.filter((o) => o.onDate === addDays(visit.onDate, -1));
  const after = others.filter((o) => o.onDate === addDays(visit.onDate, 1));
  const rests: number[] = [];
  if (before.length) rests.push((firstStart - Math.max(...before.map((v) => v.end))) / MIN);
  if (after.length) rests.push((Math.min(...after.map((v) => v.start)) - lastEnd) / MIN);
  const rest = rests.length ? Math.min(...rests) : Infinity;
  if (rest < DAILY_REST_MIN) problems.push({ code: "DAILY_REST", hard: false, restMin: Math.round(rest) });

  return { ok: problems.length === 0, overridable: problems.length > 0 && problems.every((p) => !p.hard), problems };
}

export interface Candidate {
  cleanerId: string;
  score: number;
  travelMin: number;
  fromHome: boolean;
  knowsSite: boolean;
  isPreferred: boolean;
  /** Weekly minutes left after this visit (negative = over the limit). */
  weekLeftMin: number;
  problems: Problem[];
}

export interface Ranking {
  eligible: Candidate[];
  overridable: Candidate[];
  excluded: Candidate[];
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

export function scoreCandidate(ctx: PlanContext, visit: PlanVisit, cleaner: PlanCleaner): Omit<Candidate, "problems"> {
  const others = othersOf(ctx, cleaner.id, visit.id);
  const previous = others
    .filter((o) => o.onDate === visit.onDate && o.end <= visit.start)
    .sort((a, b) => b.end - a.end)[0];
  const from = previous ? previous.areaId : cleaner.homeAreaId;
  const travel = travelMin(ctx, from, visit.areaId);
  const isPreferred = visit.preferredIds.includes(cleaner.id);
  const knowsSite = others.some((o) => o.siteId === visit.siteId);
  const weekLeftMin = cleaner.weeklyMaxMin - weekMinutes(ctx, cleaner.id, visit.onDate, visit.id) - visit.durationMin;
  const score =
    Math.round(WEIGHTS.travel * clamp01(1 - travel / MAX_SCORED_TRAVEL_MIN)) +
    (isPreferred || knowsSite ? WEIGHTS.familiarity : 0) +
    Math.round(WEIGHTS.balance * clamp01(weekLeftMin / cleaner.weeklyMaxMin));
  return { cleanerId: cleaner.id, score, travelMin: travel, fromHome: !previous, knowsSite, isPreferred, weekLeftMin };
}

/** Every cleaner except the one who has the visit, best first. */
export function rankCleaners(ctx: PlanContext, visit: PlanVisit): Ranking {
  const ranking: Ranking = { eligible: [], overridable: [], excluded: [] };
  const name = new Map(ctx.cleaners.map((c) => [c.id, c.name]));
  for (const cleaner of ctx.cleaners) {
    if (cleaner.id === visit.cleanerId) continue;
    const check = checkAssignment(ctx, visit, cleaner.id);
    const c: Candidate = { ...scoreCandidate(ctx, visit, cleaner), problems: check.problems };
    (check.ok ? ranking.eligible : check.overridable ? ranking.overridable : ranking.excluded).push(c);
  }
  const byName = (a: Candidate, b: Candidate) => (name.get(a.cleanerId) ?? "").localeCompare(name.get(b.cleanerId) ?? "", "fi");
  const best = (a: Candidate, b: Candidate) => b.score - a.score || byName(a, b);
  ranking.eligible.sort(best);
  ranking.overridable.sort(best);
  ranking.excluded.sort(byName);
  return ranking;
}

/** Problems with a visit as it is planned now (none when nobody has it). */
export function currentProblems(ctx: PlanContext, visit: PlanVisit): Problem[] {
  if (!visit.cleanerId || visit.cancelled) return [];
  return checkAssignment(ctx, visit, visit.cleanerId).problems;
}
