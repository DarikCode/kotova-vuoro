/**
 * Vuorokone scheduling logic.
 *
 * Pure functions with no React, DOM or Supabase imports, so the same rules
 * run in the browser and in the tests. Actions never mutate their input:
 * they return a new DemoData (or an error), which makes undo trivial.
 */
import { WORKDAY_END_MIN, WORKDAY_START_MIN } from "@/engine/seed";
import { conflictsWithTravel, formatTime, travelMinutes, visitEnd } from "@/engine/time";
import type {
  Cleaner,
  Customer,
  DemoData,
  DistrictId,
  Draft,
  Lang,
  LogEntry,
  Offer,
  Skill,
  Visit,
  VisitStatus,
} from "@/engine/types";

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

/** An offer is open this long (real time) before it expires. */
export const OFFER_MINUTES = 15;

/** "Tarjoa 3 parhaalle": at most this many cleaners per offer round. */
export const MAX_OFFERS = 3;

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

/** SMS offering an extra visit to a cleaner. */
export function offerSmsText(data: DemoData, visit: Visit, cleaner: Cleaner, lang: Lang): string {
  const customer = getCustomer(data, visit.customerId);
  const firstName = cleaner.name.split(" ")[0];
  const where = `${districtName(data, visit.district)}, ${customer.addressHint}`;
  return lang === "fi"
    ? `Hei ${firstName}! Tarjolla lisäkäynti tänään klo ${timeRange(visit)}: ${customer.name}, ${where}. Vastaa sovelluksessa ${OFFER_MINUTES} min kuluessa – ensimmäinen vastaaja saa käynnin. T. Työnjohto`
    : `Hi ${firstName}! An extra visit is available today at ${timeRange(visit)}: ${customer.name}, ${where}. Answer in the app within ${OFFER_MINUTES} min – the first to accept gets it. – Dispatch`;
}

/** SMS when the supervisor takes a visit off a cleaner (override rejected). */
export function visitRemovedSmsText(data: DemoData, visit: Visit, cleaner: Cleaner, lang: Lang): string {
  const customer = getCustomer(data, visit.customerId);
  const firstName = cleaner.name.split(" ")[0];
  return lang === "fi"
    ? `Hei ${firstName}! Käynti tänään klo ${timeRange(visit)} (${customer.name}) ei kuulu enää sinulle. Työnjohto etsii sille toisen tekijän. Kiitos joustavuudesta! T. Esihenkilö`
    : `Hi ${firstName}! The visit today at ${timeRange(visit)} (${customer.name}) is no longer yours. Dispatch will find someone else for it. Thanks for being flexible! – Supervisor`;
}

/** Notice to the customer when the time or day of their visit changes. */
export function customerNoticeText(
  data: DemoData,
  visit: Visit,
  change: { kind: "time"; oldStartMin: number } | { kind: "day" } | { kind: "cancelled" },
  lang: Lang,
): string {
  const customer = getCustomer(data, visit.customerId);
  if (change.kind === "cancelled") {
    return lang === "fi"
      ? `Hei ${customer.name}! Joudumme valitettavasti perumaan tämänpäiväisen siivouksenne klo ${timeRange(visit)} sairastumisen vuoksi. Otamme yhteyttä uuden ajan sopimiseksi, eikä perutusta käynnistä laskuteta. Pahoittelemme.`
      : `Hello ${customer.name}! Unfortunately we have to cancel today's cleaning at ${timeRange(visit)} due to illness. We will contact you to agree on a new time, and the cancelled visit is not charged. We apologise.`;
  }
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
  /** Offer: this visit already has offers waiting for an answer. */
  | { code: "OFFERS_OPEN" }
  | { code: "OFFER_EXPIRED" }
  /** Offer: someone else took the visit first ("Vuoro on jo täytetty"). */
  | { code: "ALREADY_FILLED" }
  /** Offer: declined or withdrawn earlier. */
  | { code: "OFFER_CLOSED" }
  | { code: "NO_OPEN_OFFERS" }
  /** Malformed request (e.g. offering to 0 or more than 3 cleaners). */
  | { code: "BAD_REQUEST" }
  /** Server mode: the signed-in role may not do this. */
  | { code: "FORBIDDEN" }
  /** Server mode: the request did not get through (offline, server error). */
  | { code: "NETWORK" };

export type ActionResult = { ok: true; data: DemoData } | { ok: false; error: ActionError };

export interface ActionOptions {
  lang?: Lang;
  /** Real time (ms) for offer expiry. Defaults to Date.now(); tests pass a fixed value. */
  nowMs?: number;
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

/**
 * Closes a visit's open offers when it is handled some other way: "filled"
 * if it now has a cleaner, otherwise "withdrawn". (The database does the
 * same with a trigger on visits.)
 */
function closeOpenOffers(d: DemoData, visit: Visit): void {
  for (const o of d.offers) {
    if (o.visitId === visit.id && o.status === "open") o.status = visit.cleanerId ? "filled" : "withdrawn";
  }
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
    for (const o of d.offers) if (o.cleanerId === cleanerId && o.status === "open") o.status = "withdrawn";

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
      delete v.overrideApproved;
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

    closeOpenOffers(d, visit);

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
    if (newStartMin !== oldStartMin) closeOpenOffers(d, visit);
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
    closeOpenOffers(d, visit);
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
    closeOpenOffers(d, visit);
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

// ---------------------------------------------------------------------------
// Offers ("Tarjoa 3 parhaalle")
// ---------------------------------------------------------------------------

/** Open and not yet past its time. */
export function isOfferOpen(o: Offer, nowMs: number): boolean {
  return o.status === "open" && Date.parse(o.expiresAt) > nowMs;
}

function expireDue(d: DemoData, nowMs: number): void {
  const due = new Set(d.offers.filter((o) => o.status === "open" && Date.parse(o.expiresAt) <= nowMs).map((o) => o.visitId));
  for (const visitId of [...due].sort()) {
    for (const o of d.offers) if (o.visitId === visitId && o.status === "open") o.status = "expired";
    addLog(d, { type: "offer_expired", visitId });
  }
}

/** Marks offers whose 15 minutes are up. Changes nothing when nothing is due. */
export function expireOffers(data: DemoData, nowMs: number): ActionResult {
  return act(data, (d) => expireDue(d, nowMs));
}

/**
 * Offers an uncovered visit to 1-3 cleaners who pass every rule. Each gets
 * an SMS draft; the visit stays uncovered until someone accepts.
 */
export function createOffers(data: DemoData, visitId: string, cleanerIds: string[], opts: ActionOptions = {}): ActionResult {
  const nowMs = opts.nowMs ?? Date.now();
  return act(data, (d) => {
    expireDue(d, nowMs);
    const visit = getVisitOrFail(d, visitId);
    if (!ASSIGNABLE.includes(visit.status)) fail({ code: "NOT_ASSIGNABLE", status: visit.status });
    if (cleanerIds.length < 1 || cleanerIds.length > MAX_OFFERS || new Set(cleanerIds).size !== cleanerIds.length) {
      fail({ code: "BAD_REQUEST" });
    }
    if (d.offers.some((o) => o.visitId === visitId && o.status === "open")) fail({ code: "OFFERS_OPEN" });

    const cleaners = cleanerIds.map((id) => {
      const cleaner = getCleanerOrFail(d, id);
      const rules = checkRules(d, visit, id);
      if (!rules.eligible) fail({ code: "RULE_BLOCKED", violations: rules.violations });
      return cleaner;
    });

    const expiresAt = new Date(nowMs + OFFER_MINUTES * 60_000).toISOString();
    for (const cleaner of cleaners) {
      d.offers.push({ id: `o-${d.offers.length + 1}`, visitId, cleanerId: cleaner.id, status: "open", expiresAt });
      addDraft(d, {
        kind: "sms",
        visitId,
        recipientName: cleaner.name,
        phone: cleaner.phone,
        body: offerSmsText(d, visit, cleaner, opts.lang ?? "fi"),
      });
    }
    addLog(d, { type: "offer", visitId, text: cleaners.map((c) => c.name).join(", ") });
  });
}

function getOwnOfferOrFail(d: DemoData, offerId: string, cleanerId: string): Offer {
  const o = d.offers.find((x) => x.id === offerId && x.cleanerId === cleanerId);
  return o ?? fail({ code: "NOT_FOUND", id: offerId });
}

/**
 * Why an offer can't be answered any more, if it can't. Same order as the
 * server. `visit` is undefined when this login can no longer see it (a
 * cleaner sees an offered visit only while her offer is open).
 */
function offerClosedError(o: Offer, visit: Visit | undefined, nowMs: number): ActionError | null {
  if (o.status === "filled" || o.status === "accepted" || (visit && !ASSIGNABLE.includes(visit.status))) {
    return { code: "ALREADY_FILLED" };
  }
  if (o.status === "expired" || (o.status === "open" && Date.parse(o.expiresAt) <= nowMs)) return { code: "OFFER_EXPIRED" };
  if (o.status !== "open") return { code: "OFFER_CLOSED" };
  if (!visit) return { code: "ALREADY_FILLED" };
  return null;
}

/** The cleaner takes an offered visit. First one wins; the others' offers become "filled". */
export function acceptOffer(data: DemoData, offerId: string, cleanerId: string, nowMs: number): ActionResult {
  return act(data, (d) => {
    const o = getOwnOfferOrFail(d, offerId, cleanerId);
    const found = d.visits.find((v) => v.id === o.visitId);
    const closed = offerClosedError(o, found, nowMs);
    if (closed) fail(closed);
    const visit = found!;
    const rules = checkRules(d, visit, cleanerId);
    if (!rules.eligible) fail({ code: "RULE_BLOCKED", violations: rules.violations });

    o.status = "accepted";
    visit.cleanerId = cleanerId;
    visit.status = "covered";
    delete visit.overrideReason;
    delete visit.overrideApproved;
    closeOpenOffers(d, visit);
    addLog(d, { type: "offer_accepted", visitId: visit.id, cleanerId });
  });
}

export function declineOffer(data: DemoData, offerId: string, cleanerId: string, nowMs: number): ActionResult {
  return act(data, (d) => {
    const o = getOwnOfferOrFail(d, offerId, cleanerId);
    const closed = offerClosedError(o, d.visits.find((v) => v.id === o.visitId), nowMs);
    // Declining a visit that was meanwhile given to someone else: same answer.
    if (closed) fail(closed);
    o.status = "declined";
    addLog(d, { type: "offer_declined", visitId: o.visitId, cleanerId });
  });
}

/** The dispatcher takes back the open offers for a visit. */
export function withdrawOffers(data: DemoData, visitId: string): ActionResult {
  return act(data, (d) => {
    const open = d.offers.filter((o) => o.visitId === visitId && o.status === "open");
    if (open.length === 0) fail({ code: "NO_OPEN_OFFERS" });
    for (const o of open) o.status = "withdrawn";
    addLog(d, { type: "offers_withdrawn", visitId });
  });
}

// ---------------------------------------------------------------------------
// Supervisor decisions
// ---------------------------------------------------------------------------

/** Approve an override (or a visit flagged because it had started): it counts as covered. */
export function approveOverride(data: DemoData, visitId: string): ActionResult {
  return act(data, (d) => {
    const visit = getVisitOrFail(d, visitId);
    if (visit.status !== "warning") fail({ code: "NOT_ASSIGNABLE", status: visit.status });
    visit.status = "covered";
    visit.overrideApproved = true;
    addLog(d, { type: "override_approved", visitId, ...(visit.cleanerId ? { cleanerId: visit.cleanerId } : {}) });
  });
}

/** Reject: the visit goes back to the dispatcher, and the cleaner gets a message draft. */
export function rejectOverride(data: DemoData, visitId: string, opts: ActionOptions = {}): ActionResult {
  return act(data, (d) => {
    const visit = getVisitOrFail(d, visitId);
    if (visit.status !== "warning" || !visit.cleanerId) fail({ code: "NOT_ASSIGNABLE", status: visit.status });
    if (checkInState(d, visitId) !== "none") fail({ code: "ALREADY_STARTED" });
    const cleaner = getCleaner(d, visit.cleanerId);

    visit.originalCleanerId ??= cleaner.id;
    visit.cleanerId = null;
    visit.status = "uncovered";
    delete visit.overrideReason;
    delete visit.overrideApproved;
    delete visit.note;
    addLog(d, { type: "override_rejected", visitId, cleanerId: cleaner.id });
    addDraft(d, {
      kind: "sms",
      visitId,
      recipientName: cleaner.name,
      phone: cleaner.phone,
      body: visitRemovedSmsText(d, visit, cleaner, opts.lang ?? "fi"),
    });
  });
}

export type EscalationOutcome = "external" | "cancelled";

/** Escalated visit: an outside substitute does it, or it is cancelled with a customer message. */
export function resolveEscalation(
  data: DemoData,
  visitId: string,
  outcome: EscalationOutcome,
  opts: ActionOptions = {},
): ActionResult {
  return act(data, (d) => {
    const visit = getVisitOrFail(d, visitId);
    if (visit.status !== "escalated") fail({ code: "NOT_ASSIGNABLE", status: visit.status });
    visit.status = outcome;
    visit.cleanerId = null;
    addLog(d, { type: outcome, visitId });
    if (outcome === "cancelled") {
      addCustomerDraft(d, visit, customerNoticeText(d, visit, { kind: "cancelled" }, opts.lang ?? "fi"));
    }
  });
}

export type Summary = Record<VisitStatus, number>;

export function summary(data: DemoData): Summary {
  const counts: Summary = {
    planned: 0,
    covered: 0,
    uncovered: 0,
    warning: 0,
    moved: 0,
    escalated: 0,
    external: 0,
    cancelled: 0,
  };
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
