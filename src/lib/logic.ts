/**
 * Vuorokone scheduling logic.
 *
 * Pure functions with no React, DOM or Supabase imports, so the same rules
 * run in the browser and in the tests. Actions never mutate their input:
 * they return a new DemoData (or an error), which makes undo trivial.
 */
import { WORKDAY_END_MIN, WORKDAY_START_MIN } from "@/lib/seed";
import { conflictsWithTravel, formatTime, travelMinutes, visitEnd } from "@/lib/time";
import type {
  Cleaner,
  Customer,
  DemoData,
  DistrictId,
  Draft,
  Lang,
  LogEntry,
  Skill,
  Visit,
  VisitStatus,
} from "@/lib/types";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Finnish Working Hours Act baseline (simplified: no collective-agreement exceptions). */
export const DAILY_REST_MIN = 11 * 60;

/** Soft-score weights. They add up to 100 so a score reads like a percentage. */
export const WEIGHTS = { travel: 50, familiarity: 25, balance: 25 } as const;

/** Travel this long or longer gives 0 travel points. */
export const MAX_SCORED_TRAVEL_MIN = 40;

/** Minimum length of a written override reason. */
export const MIN_OVERRIDE_REASON_LENGTH = 5;

/** Granularity of suggested new start times. */
export const SHIFT_STEP_MIN = 30;

// ---------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------

export type Violation =
  | { code: "ABSENT"; overridable: false }
  | { code: "SKILL"; overridable: false; missing: Skill[] }
  | { code: "OVERLAP"; overridable: false; withVisitId: string; travelMin: number }
  | { code: "WEEKLY_LIMIT"; overridable: true; overByMin: number }
  | { code: "DAILY_REST"; overridable: true; restMin: number };

export type RuleCode = Violation["code"];

export interface RuleResult {
  eligible: boolean;
  /** True when every violation can be overridden with a written reason. */
  overridable: boolean;
  violations: Violation[];
}

/** A visit, possibly at a hypothetical start time (used by time-shift search). */
type VisitLike = Pick<Visit, "id" | "startMin" | "durationMin" | "district" | "requiredSkills">;

export function isAbsent(data: DemoData, cleanerId: string): boolean {
  return data.absences.some((a) => a.cleanerId === cleanerId);
}

export type CheckInState = "none" | "in" | "out";

/** "in" = the cleaner is there now (in progress), "out" = done. */
export function checkInState(data: DemoData, visitId: string): CheckInState {
  const c = data.checkIns.find((x) => x.visitId === visitId);
  return !c ? "none" : c.checkedOut ? "out" : "in";
}

/** The cleaner's visits today, excluding one visit (the one being checked). */
function otherVisits(data: DemoData, cleanerId: string, exceptVisitId: string): Visit[] {
  return data.visits.filter((v) => v.cleanerId === cleanerId && v.id !== exceptVisitId);
}

/** Minutes the cleaner already has today, excluding one visit. */
export function plannedMinutesToday(data: DemoData, cleanerId: string, exceptVisitId = ""): number {
  return otherVisits(data, cleanerId, exceptVisitId).reduce((sum, v) => sum + v.durationMin, 0);
}

/** Weekly minutes left if the cleaner also took this visit (negative = over the limit). */
export function remainingWeeklyMin(data: DemoData, cleaner: Cleaner, visit: VisitLike): number {
  return (
    cleaner.weeklyMaxMin -
    cleaner.workedThisWeekMin -
    plannedMinutesToday(data, cleaner.id, visit.id) -
    visit.durationMin
  );
}

/**
 * Checks every rule for giving `visit` to `cleanerId`.
 * Hard rules (ABSENT, SKILL, OVERLAP) can never be overridden.
 * WEEKLY_LIMIT and DAILY_REST can, with a written reason.
 */
export function checkRules(data: DemoData, visit: VisitLike, cleanerId: string): RuleResult {
  const cleaner = getCleaner(data, cleanerId);
  const violations: Violation[] = [];

  if (isAbsent(data, cleanerId)) {
    violations.push({ code: "ABSENT", overridable: false });
  }

  const missing = visit.requiredSkills.filter((s) => !cleaner.skills.includes(s));
  if (missing.length > 0) {
    violations.push({ code: "SKILL", overridable: false, missing });
  }

  const others = otherVisits(data, cleanerId, visit.id);
  const clash = others
    .filter((o) => conflictsWithTravel(data.travel, o, visit))
    .sort((a, b) => a.startMin - b.startMin)[0];
  if (clash) {
    violations.push({
      code: "OVERLAP",
      overridable: false,
      withVisitId: clash.id,
      travelMin: travelMinutes(data.travel, clash.district, visit.district),
    });
  }

  const remaining = remainingWeeklyMin(data, cleaner, visit);
  if (remaining < 0) {
    violations.push({ code: "WEEKLY_LIMIT", overridable: true, overByMin: -remaining });
  }

  // Rest is measured from yesterday's last visit to today's first visit.
  const firstStartToday = Math.min(visit.startMin, ...others.map((o) => o.startMin));
  const restMin = firstStartToday - cleaner.prevShiftEndMin;
  if (restMin < DAILY_REST_MIN) {
    violations.push({ code: "DAILY_REST", overridable: true, restMin });
  }

  return {
    eligible: violations.length === 0,
    overridable: violations.length > 0 && violations.every((v) => v.overridable),
    violations,
  };
}

// ---------------------------------------------------------------------------
// Ranking
// ---------------------------------------------------------------------------

export interface ScoreBreakdown {
  travel: number;
  familiarity: number;
  balance: number;
}

export interface Candidate {
  cleanerId: string;
  score: number;
  breakdown: ScoreBreakdown;
  /** Minutes from the cleaner's previous location to this visit. */
  travelMin: number;
  /** Where the cleaner comes from: their previous visit, or home. */
  fromDistrict: DistrictId;
  /** True when there is no earlier visit today, so the cleaner starts from home. */
  fromHome: boolean;
  knowsCustomer: boolean;
  isPreferred: boolean;
  /** Weekly minutes left after this visit (negative = over the limit). */
  remainingWeeklyMin: number;
  violations: Violation[];
}

export interface Ranking {
  /** Pass every rule. Best first. */
  eligible: Candidate[];
  /** Only overridable violations. Best first. */
  overridable: Candidate[];
  /** At least one hard violation. Sorted by name. */
  excluded: Candidate[];
}

/** The cleaner's last visit that ends before this one, if any. */
function previousVisit(data: DemoData, cleaner: Cleaner, visit: VisitLike): Visit | undefined {
  return otherVisits(data, cleaner.id, visit.id)
    .filter((o) => visitEnd(o) <= visit.startMin)
    .sort((a, b) => visitEnd(b) - visitEnd(a))[0];
}

/** The district a cleaner travels from: the last visit that ends before this one, else home. */
export function originDistrict(data: DemoData, cleaner: Cleaner, visit: VisitLike): DistrictId {
  return previousVisit(data, cleaner, visit)?.district ?? cleaner.homeDistrict;
}

export function scoreCandidate(
  data: DemoData,
  visit: VisitLike & Pick<Visit, "customerId">,
  cleaner: Cleaner,
): Omit<Candidate, "violations"> {
  const customer = getCustomer(data, visit.customerId);
  const previous = previousVisit(data, cleaner, visit);
  const fromDistrict = previous?.district ?? cleaner.homeDistrict;
  const travelMin = travelMinutes(data.travel, fromDistrict, visit.district);
  const knowsCustomer = cleaner.knownCustomerIds.includes(customer.id);
  const isPreferred = customer.preferredCleanerId === cleaner.id;
  const remaining = remainingWeeklyMin(data, cleaner, visit);

  const breakdown: ScoreBreakdown = {
    travel: Math.round(WEIGHTS.travel * clamp01(1 - travelMin / MAX_SCORED_TRAVEL_MIN)),
    familiarity: knowsCustomer || isPreferred ? WEIGHTS.familiarity : 0,
    balance: Math.round(WEIGHTS.balance * clamp01(remaining / cleaner.weeklyMaxMin)),
  };

  return {
    cleanerId: cleaner.id,
    score: breakdown.travel + breakdown.familiarity + breakdown.balance,
    breakdown,
    travelMin,
    fromDistrict,
    fromHome: previous === undefined,
    knowsCustomer,
    isPreferred,
    remainingWeeklyMin: remaining,
  };
}

const byName = (data: DemoData) => (a: Candidate, b: Candidate) =>
  getCleaner(data, a.cleanerId).name.localeCompare(getCleaner(data, b.cleanerId).name, "fi");

/** Ranks every cleaner (except the one who already has the visit) for a visit. */
export function rankCandidates(data: DemoData, visit: Visit): Ranking {
  const ranking: Ranking = { eligible: [], overridable: [], excluded: [] };

  for (const cleaner of data.cleaners) {
    if (cleaner.id === visit.cleanerId) continue;
    const rules = checkRules(data, visit, cleaner.id);
    const candidate: Candidate = { ...scoreCandidate(data, visit, cleaner), violations: rules.violations };
    if (rules.eligible) ranking.eligible.push(candidate);
    else if (rules.overridable) ranking.overridable.push(candidate);
    else ranking.excluded.push(candidate);
  }

  const bestFirst = (a: Candidate, b: Candidate) => b.score - a.score || byName(data)(a, b);
  ranking.eligible.sort(bestFirst);
  ranking.overridable.sort(bestFirst);
  ranking.excluded.sort(byName(data));
  return ranking;
}

// ---------------------------------------------------------------------------
// Time shifts (for visits with no eligible candidate)
// ---------------------------------------------------------------------------

export interface TimeSlot {
  startMin: number;
  /** Eligible cleaners at that time, best first. */
  candidateIds: string[];
}

/**
 * Start times inside the working day, from "now" on, where at least one
 * cleaner passes every rule. The current start time is not included.
 */
export function suggestTimeShifts(data: DemoData, visitId: string, stepMin = SHIFT_STEP_MIN): TimeSlot[] {
  const visit = getVisit(data, visitId);
  const first = Math.ceil(Math.max(data.nowMin, WORKDAY_START_MIN) / stepMin) * stepMin;
  const slots: TimeSlot[] = [];

  for (let start = first; start + visit.durationMin <= WORKDAY_END_MIN; start += stepMin) {
    if (start === visit.startMin) continue;
    const moved: Visit = { ...visit, startMin: start };
    const eligible = rankCandidates(data, moved).eligible;
    if (eligible.length > 0) {
      slots.push({ startMin: start, candidateIds: eligible.map((c) => c.cleanerId) });
    }
  }
  return slots;
}

// ---------------------------------------------------------------------------
// Message drafts
// ---------------------------------------------------------------------------

function districtName(data: DemoData, id: DistrictId): string {
  return data.districts.find((d) => d.id === id)?.name ?? id;
}

function timeRange(v: Pick<Visit, "startMin" | "durationMin">): string {
  return `${formatTime(v.startMin)}–${formatTime(visitEnd(v))}`;
}

/** SMS to the cleaner who takes over a visit. */
export function cleanerSmsText(data: DemoData, visit: Visit, cleaner: Cleaner, lang: Lang): string {
  const customer = getCustomer(data, visit.customerId);
  const firstName = cleaner.name.split(" ")[0];
  const where = `${districtName(data, visit.district)}, ${customer.addressHint}`;
  return lang === "fi"
    ? `Hei ${firstName}! Sinulle on lisätty käynti tänään klo ${timeRange(visit)}: ${customer.name}, ${where}. Kuittaa sovelluksessa. T. Työnjohto`
    : `Hi ${firstName}! A visit has been added for you today at ${timeRange(visit)}: ${customer.name}, ${where}. Please confirm in the app. – Dispatch`;
}

/** Notice to the customer when the time or day of their visit changes. */
export function customerNoticeText(
  data: DemoData,
  visit: Visit,
  change: { kind: "time"; oldStartMin: number } | { kind: "day" },
  lang: Lang,
): string {
  const customer = getCustomer(data, visit.customerId);
  if (change.kind === "time") {
    return lang === "fi"
      ? `Hei ${customer.name}! Tämänpäiväinen siivouksenne siirtyy klo ${formatTime(change.oldStartMin)} → klo ${timeRange(visit)}. Jos aika ei sovi, vastaa tähän viestiin. Pahoittelemme muutosta.`
      : `Hello ${customer.name}! Today's cleaning moves from ${formatTime(change.oldStartMin)} to ${timeRange(visit)}. If the time doesn't suit you, reply to this message. Sorry for the change.`;
  }
  return lang === "fi"
    ? `Hei ${customer.name}! Tämänpäiväinen siivouksenne klo ${timeRange(visit)} joudutaan siirtämään toiselle päivälle sairastumisen vuoksi. Otamme yhteyttä uuden ajan sopimiseksi. Pahoittelemme muutosta.`
    : `Hello ${customer.name}! Today's cleaning at ${timeRange(visit)} has to be moved to another day due to illness. We will contact you to agree on a new time. Sorry for the change.`;
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

export type ActionError =
  | { code: "NOT_FOUND"; id: string }
  | { code: "NOT_ASSIGNABLE"; status: VisitStatus }
  | { code: "RULE_BLOCKED"; violations: Violation[] }
  | { code: "OVERRIDE_REASON_REQUIRED"; violations: Violation[] }
  | { code: "OUTSIDE_WORKDAY" }
  | { code: "IN_THE_PAST" }
  | { code: "ALREADY_STARTED" }
  /** Check-in: the cleaner has been reported sick today. */
  | { code: "ABSENT_TODAY" }
  | { code: "ALREADY_CHECKED_IN" }
  /** Check-in: she is still checked in to another visit. */
  | { code: "OTHER_VISIT_OPEN" }
  /** Check-out: there is no open check-in for this visit. */
  | { code: "NOT_CHECKED_IN" }
  /** Server mode: the signed-in role may not do this. */
  | { code: "FORBIDDEN" }
  /** Server mode: the request did not get through (offline, server error). */
  | { code: "NETWORK" };

export type ActionResult = { ok: true; data: DemoData } | { ok: false; error: ActionError };

export interface ActionOptions {
  lang?: Lang;
}

class ActionFailure extends Error {
  constructor(readonly error: ActionError) {
    super(error.code);
  }
}

/** Runs `fn` on a deep copy; any ActionFailure becomes an error result. */
function act(data: DemoData, fn: (draft: DemoData) => void): ActionResult {
  const next = structuredClone(data);
  try {
    fn(next);
    return { ok: true, data: next };
  } catch (e) {
    if (e instanceof ActionFailure) return { ok: false, error: e.error };
    throw e;
  }
}

function fail(error: ActionError): never {
  throw new ActionFailure(error);
}

function addLog(data: DemoData, entry: Omit<LogEntry, "id" | "atMin">): void {
  data.log.unshift({ id: `l-${data.log.length + 1}`, atMin: data.nowMin, ...entry });
}

function addDraft(data: DemoData, draft: Omit<Draft, "id" | "atMin">): void {
  data.outbox.unshift({ id: `d-${data.outbox.length + 1}`, atMin: data.nowMin, ...draft });
}

/** Statuses a dispatcher may (re)assign. Covered visits must be freed first. */
const ASSIGNABLE: VisitStatus[] = ["uncovered", "escalated"];

/**
 * Marks a cleaner sick for the rest of today.
 * Visits that have not started become uncovered. A visit already in
 * progress (by the clock, or because she has checked in) is not reassigned
 * automatically; it is flagged for the supervisor. A checked-out visit is done.
 * Reporting the same cleaner twice only adds a log entry.
 */
export function reportSick(data: DemoData, cleanerId: string, reason?: string): ActionResult {
  return act(data, (d) => {
    getCleanerOrFail(d, cleanerId);
    if (isAbsent(d, cleanerId)) {
      addLog(d, { type: "sick_duplicate", cleanerId });
      return;
    }
    d.absences.push({ cleanerId, atMin: d.nowMin, ...(reason?.trim() ? { reason: reason.trim() } : {}) });
    addLog(d, { type: "sick", cleanerId, ...(reason?.trim() ? { text: reason.trim() } : {}) });

    for (const v of d.visits) {
      if (v.cleanerId !== cleanerId) continue;
      const checkIn = checkInState(d, v.id);
      if (checkIn === "out") continue; // done
      if (checkIn === "none" && visitEnd(v) <= d.nowMin) continue; // already done
      if (checkIn === "in" || v.startMin < d.nowMin) {
        v.status = "warning";
        v.note = "started";
        addLog(d, { type: "started_flagged", visitId: v.id, cleanerId });
        continue;
      }
      v.originalCleanerId ??= cleanerId;
      v.cleanerId = null;
      v.status = "uncovered";
      delete v.overrideReason;
    }
  });
}

/**
 * Gives an uncovered visit to a cleaner.
 * Hard-rule violations always fail. Overridable ones need a written reason;
 * the visit is then saved with status "warning" for supervisor review.
 * The server re-checks the same rules, so a stale UI cannot double-book.
 */
export function assignVisit(
  data: DemoData,
  visitId: string,
  cleanerId: string,
  opts: ActionOptions & { overrideReason?: string } = {},
): ActionResult {
  return act(data, (d) => {
    const visit = getVisitOrFail(d, visitId);
    const cleaner = getCleanerOrFail(d, cleanerId);
    if (!ASSIGNABLE.includes(visit.status)) fail({ code: "NOT_ASSIGNABLE", status: visit.status });

    const rules = checkRules(d, visit, cleanerId);
    if (!rules.eligible && !rules.overridable) fail({ code: "RULE_BLOCKED", violations: rules.violations });

    const reason = opts.overrideReason?.trim() ?? "";
    if (rules.overridable && reason.length < MIN_OVERRIDE_REASON_LENGTH) {
      fail({ code: "OVERRIDE_REASON_REQUIRED", violations: rules.violations });
    }

    visit.cleanerId = cleanerId;
    if (rules.overridable) {
      visit.status = "warning";
      visit.overrideReason = reason;
      addLog(d, { type: "assign_override", visitId, cleanerId, text: reason });
    } else {
      visit.status = "covered";
      delete visit.overrideReason;
      addLog(d, { type: "assign", visitId, cleanerId });
    }

    addDraft(d, {
      kind: "sms",
      visitId,
      recipientName: cleaner.name,
      phone: cleaner.phone,
      body: cleanerSmsText(d, visit, cleaner, opts.lang ?? "fi"),
    });
  });
}

/** Moves an unassigned visit to a new start time today and drafts a customer notice. */
export function shiftVisit(data: DemoData, visitId: string, newStartMin: number, opts: ActionOptions = {}): ActionResult {
  return act(data, (d) => {
    const visit = getVisitOrFail(d, visitId);
    if (!ASSIGNABLE.includes(visit.status)) fail({ code: "NOT_ASSIGNABLE", status: visit.status });
    if (newStartMin < d.nowMin) fail({ code: "IN_THE_PAST" });
    if (newStartMin < WORKDAY_START_MIN || newStartMin + visit.durationMin > WORKDAY_END_MIN) {
      fail({ code: "OUTSIDE_WORKDAY" });
    }

    const oldStartMin = visit.startMin;
    visit.startMin = newStartMin;
    addLog(d, { type: "shift", visitId, text: `${formatTime(oldStartMin)} → ${formatTime(newStartMin)}` });
    addCustomerDraft(d, visit, customerNoticeText(d, visit, { kind: "time", oldStartMin }, opts.lang ?? "fi"));
  });
}

/** Takes a visit off today's plan; the customer is told a new day will be agreed. */
export function moveToAnotherDay(data: DemoData, visitId: string, opts: ActionOptions = {}): ActionResult {
  return act(data, (d) => {
    const visit = getVisitOrFail(d, visitId);
    if (!ASSIGNABLE.includes(visit.status)) fail({ code: "NOT_ASSIGNABLE", status: visit.status });
    visit.status = "moved";
    visit.cleanerId = null;
    addLog(d, { type: "move_day", visitId });
    addCustomerDraft(d, visit, customerNoticeText(d, visit, { kind: "day" }, opts.lang ?? "fi"));
  });
}

/** Hands an uncovered visit to the supervisor. */
export function escalateVisit(data: DemoData, visitId: string, note?: string): ActionResult {
  return act(data, (d) => {
    const visit = getVisitOrFail(d, visitId);
    if (visit.status !== "uncovered") fail({ code: "NOT_ASSIGNABLE", status: visit.status });
    visit.status = "escalated";
    if (note?.trim()) visit.note = note.trim();
    addLog(d, { type: "escalate", visitId, ...(note?.trim() ? { text: note.trim() } : {}) });
  });
}

function addCustomerDraft(d: DemoData, visit: Visit, body: string): void {
  const customer = getCustomer(d, visit.customerId);
  addDraft(d, { kind: "customer", visitId: visit.id, recipientName: customer.name, phone: customer.phone, body });
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

/** Statuses a cleaner may check in to (her own, still on the plan). */
const CHECKABLE: VisitStatus[] = ["planned", "covered", "warning"];

/**
 * The cleaner arrives at one of her own visits. One visit at a time:
 * she must check out of the previous one first. Same checks as check_in().
 */
export function checkIn(data: DemoData, visitId: string, cleanerId: string): ActionResult {
  return act(data, (d) => {
    const v = getVisitOrFail(d, visitId);
    // Someone else's visit looks the same as a missing one (as on the server).
    if (v.cleanerId !== cleanerId) fail({ code: "NOT_FOUND", id: visitId });
    if (isAbsent(d, cleanerId)) fail({ code: "ABSENT_TODAY" });
    if (!CHECKABLE.includes(v.status)) fail({ code: "NOT_ASSIGNABLE", status: v.status });
    if (checkInState(d, visitId) !== "none") fail({ code: "ALREADY_CHECKED_IN" });
    if (d.checkIns.some((c) => c.cleanerId === cleanerId && !c.checkedOut)) fail({ code: "OTHER_VISIT_OPEN" });
    d.checkIns.push({ visitId, cleanerId, checkedOut: false });
    addLog(d, { type: "check_in", visitId, cleanerId });
  });
}

/** The cleaner leaves: the visit is done. */
export function checkOut(data: DemoData, visitId: string, cleanerId: string): ActionResult {
  return act(data, (d) => {
    const c = d.checkIns.find((x) => x.visitId === visitId && x.cleanerId === cleanerId);
    if (!c || c.checkedOut) fail({ code: "NOT_CHECKED_IN" });
    c.checkedOut = true;
    addLog(d, { type: "check_out", visitId, cleanerId });
  });
}

export type Summary = Record<VisitStatus, number>;

export function summary(data: DemoData): Summary {
  const counts: Summary = { planned: 0, covered: 0, uncovered: 0, warning: 0, moved: 0, escalated: 0 };
  for (const v of data.visits) counts[v.status] += 1;
  return counts;
}

/** Visits waiting for the dispatcher, earliest first. */
export function uncoveredVisits(data: DemoData): Visit[] {
  return data.visits
    .filter((v) => v.status === "uncovered")
    .sort((a, b) => a.startMin - b.startMin || a.id.localeCompare(b.id));
}

/**
 * Invariant check: pairs of visits one cleaner cannot both do, and visits
 * held by an absent cleaner. Must always be empty; used by tests and
 * (in development) by the UI.
 */
export function findConflicts(data: DemoData): { visitIds: string[]; reason: "overlap" | "absent" }[] {
  const out: { visitIds: string[]; reason: "overlap" | "absent" }[] = [];
  const assigned = data.visits.filter((v) => v.cleanerId !== null);
  for (const [i, a] of assigned.entries()) {
    if (isAbsent(data, a.cleanerId!) && a.note !== "started") out.push({ visitIds: [a.id], reason: "absent" });
    for (const b of assigned.slice(i + 1)) {
      if (a.cleanerId === b.cleanerId && conflictsWithTravel(data.travel, a, b)) {
        out.push({ visitIds: [a.id, b.id], reason: "overlap" });
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Lookups
// ---------------------------------------------------------------------------

export function getCleaner(data: DemoData, id: string): Cleaner {
  const c = data.cleaners.find((x) => x.id === id);
  if (!c) throw new Error(`unknown cleaner ${id}`);
  return c;
}

export function getCustomer(data: DemoData, id: string): Customer {
  const c = data.customers.find((x) => x.id === id);
  if (!c) throw new Error(`unknown customer ${id}`);
  return c;
}

export function getVisit(data: DemoData, id: string): Visit {
  const v = data.visits.find((x) => x.id === id);
  if (!v) throw new Error(`unknown visit ${id}`);
  return v;
}

function getCleanerOrFail(data: DemoData, id: string): Cleaner {
  return data.cleaners.find((x) => x.id === id) ?? fail({ code: "NOT_FOUND", id });
}

function getVisitOrFail(data: DemoData, id: string): Visit {
  return data.visits.find((x) => x.id === id) ?? fail({ code: "NOT_FOUND", id });
}

function clamp01(n: number): number {
  return Math.min(1, Math.max(0, n));
}
