import { describe, expect, it } from "vitest";
import { applyCommand, type Command } from "@/lib/commands";
import {
  acceptOffer,
  approveOverride,
  assignVisit,
  createOffers,
  declineOffer,
  escalateVisit,
  expireOffers,
  findConflicts,
  moveToAnotherDay,
  OFFER_MINUTES,
  rejectOverride,
  reportSick,
  resolveEscalation,
  shiftVisit,
  summary,
  type ActionResult,
} from "@/lib/logic";
import { minutesLeft, nextOfferExpiry, openOffersFor, visitOffers } from "@/lib/offers";
import { commandToRpc, offerDbId } from "@/lib/remote/mapping";
import { createDemoData } from "@/lib/seed";
import { createStore } from "@/lib/store";
import { memoryStorage } from "@/lib/storage/types";
import { escalatedVisits, figures, resolvedOtherwise, reviewQueue } from "@/lib/supervisor";
import type { DemoData } from "@/lib/types";

const T0 = Date.parse("2026-12-01T05:00:00Z");
const MIN = 60_000;

function ok(result: ActionResult): DemoData {
  if (!result.ok) throw new Error(`expected ok, got ${JSON.stringify(result.error)}`);
  return result.data;
}
function err(result: ActionResult) {
  if (result.ok) throw new Error("expected an error");
  return result.error;
}

/** Aino sick; v-01 offered to Mikko, Elina and Ville (all eligible) at T0. */
function offered(): DemoData {
  const sick = ok(reportSick(createDemoData(), "c-aino"));
  return ok(createOffers(sick, "v-01", ["c-mikko", "c-elina", "c-ville"], { nowMs: T0, lang: "fi" }));
}

describe("createOffers", () => {
  it("offers to up to 3 eligible cleaners, with SMS drafts and a log entry; the visit stays uncovered", () => {
    const d = offered();
    expect(d.offers.map((o) => [o.id, o.cleanerId, o.status])).toEqual([
      ["o-1", "c-mikko", "open"],
      ["o-2", "c-elina", "open"],
      ["o-3", "c-ville", "open"],
    ]);
    expect(d.offers[0]!.expiresAt).toBe(new Date(T0 + OFFER_MINUTES * MIN).toISOString());
    expect(d.visits.find((v) => v.id === "v-01")).toMatchObject({ status: "uncovered", cleanerId: null });
    expect(d.outbox.slice(0, 3).map((m) => m.recipientName)).toEqual(["Ville Laaksonen", "Elina Mäkinen", "Mikko Salonen"]);
    expect(d.outbox[2]!.body).toMatch(/^Hei Mikko! Tarjolla lisäkäynti tänään klo 07:45–09:45/);
    expect(d.log[0]).toMatchObject({ type: "offer", visitId: "v-01", text: "Mikko Salonen, Elina Mäkinen, Ville Laaksonen" });
  });

  it("writes the SMS in English when asked", () => {
    const sick = ok(reportSick(createDemoData(), "c-aino"));
    const d = ok(createOffers(sick, "v-01", ["c-mikko"], { nowMs: T0, lang: "en" }));
    expect(d.outbox[0]!.body).toMatch(/^Hi Mikko! An extra visit is available/);
  });

  it("refuses: covered visit, 0 or 4 cleaners, duplicates, someone who breaks a rule, a second round", () => {
    const sick = ok(reportSick(createDemoData(), "c-aino"));
    expect(err(createOffers(createDemoData(), "v-01", ["c-mikko"], { nowMs: T0 }))).toEqual({ code: "NOT_ASSIGNABLE", status: "planned" });
    expect(err(createOffers(sick, "v-01", [], { nowMs: T0 }))).toEqual({ code: "BAD_REQUEST" });
    expect(err(createOffers(sick, "v-01", ["c-mikko", "c-elina", "c-ville", "c-sanna"], { nowMs: T0 }))).toEqual({ code: "BAD_REQUEST" });
    expect(err(createOffers(sick, "v-01", ["c-mikko", "c-mikko"], { nowMs: T0 }))).toEqual({ code: "BAD_REQUEST" });
    expect(err(createOffers(sick, "v-01", ["c-tuomas"], { nowMs: T0 }))).toMatchObject({ code: "RULE_BLOCKED" }); // rest rule
    expect(err(createOffers(sick, "v-01", ["c-nobody"], { nowMs: T0 }))).toEqual({ code: "NOT_FOUND", id: "c-nobody" });
    expect(err(createOffers(offered(), "v-01", ["c-sanna"], { nowMs: T0 }))).toEqual({ code: "OFFERS_OPEN" });
  });

  it("a new round is allowed once the previous one has expired (and the expiry is logged)", () => {
    const d = ok(createOffers(offered(), "v-01", ["c-elina"], { nowMs: T0 + 16 * MIN }));
    expect(d.offers.map((o) => o.status)).toEqual(["expired", "expired", "expired", "open"]);
    expect(d.log.map((l) => l.type).slice(0, 2)).toEqual(["offer", "offer_expired"]);
  });
});

describe("acceptOffer / declineOffer", () => {
  it("the first to accept gets the visit; the others become 'filled'", () => {
    const d = ok(acceptOffer(offered(), "o-2", "c-elina", T0 + MIN));
    expect(d.visits.find((v) => v.id === "v-01")).toMatchObject({ cleanerId: "c-elina", status: "covered" });
    expect(d.offers.map((o) => o.status)).toEqual(["filled", "accepted", "filled"]);
    expect(d.log[0]).toMatchObject({ type: "offer_accepted", visitId: "v-01", cleanerId: "c-elina" });
    // The second one is too late: "Vuoro on jo täytetty".
    expect(err(acceptOffer(d, "o-1", "c-mikko", T0 + 2 * MIN))).toEqual({ code: "ALREADY_FILLED" });
    expect(err(declineOffer(d, "o-1", "c-mikko", T0 + 2 * MIN))).toEqual({ code: "ALREADY_FILLED" });
    expect(findConflicts(d)).toEqual([]);
  });

  it("only her own offer, only while it is open", () => {
    const d = offered();
    expect(err(acceptOffer(d, "o-1", "c-elina", T0))).toEqual({ code: "NOT_FOUND", id: "o-1" });
    expect(err(acceptOffer(d, "o-1", "c-mikko", T0 + OFFER_MINUTES * MIN))).toEqual({ code: "OFFER_EXPIRED" });
    const declined = ok(declineOffer(d, "o-1", "c-mikko", T0));
    expect(declined.offers[0]!.status).toBe("declined");
    expect(declined.log[0]).toMatchObject({ type: "offer_declined", cleanerId: "c-mikko" });
    expect(err(acceptOffer(declined, "o-1", "c-mikko", T0))).toEqual({ code: "OFFER_CLOSED" });
    expect(err(declineOffer(declined, "o-1", "c-mikko", T0))).toEqual({ code: "OFFER_CLOSED" });
    const expired = ok(expireOffers(d, T0 + 20 * MIN));
    expect(err(declineOffer(expired, "o-1", "c-mikko", T0))).toEqual({ code: "OFFER_EXPIRED" });
  });

  it("after losing, her screen no longer sees the visit: still a clear 'already filled'", () => {
    const won = ok(acceptOffer(offered(), "o-2", "c-elina", T0));
    // What Mikko's login can read now: his offer (filled), but not the visit.
    const mikkosView = { ...won, visits: won.visits.filter((v) => v.id !== "v-01") };
    expect(err(acceptOffer(mikkosView, "o-1", "c-mikko", T0))).toEqual({ code: "ALREADY_FILLED" });
    expect(err(declineOffer(mikkosView, "o-1", "c-mikko", T0))).toEqual({ code: "ALREADY_FILLED" });
    const openButHidden = { ...offered(), visits: offered().visits.filter((v) => v.id !== "v-01") };
    expect(err(acceptOffer(openButHidden, "o-1", "c-mikko", T0))).toEqual({ code: "ALREADY_FILLED" });
  });

  it("re-checks the rules at accept time (her day may have changed)", () => {
    // Mikko becomes unavailable after the offer was sent.
    const d = offered();
    d.absences.push({ cleanerId: "c-mikko", atMin: d.nowMin }); // bypassing reportSick on purpose
    expect(err(acceptOffer(d, "o-1", "c-mikko", T0))).toMatchObject({ code: "RULE_BLOCKED" });
  });
});

describe("offers close when the visit is handled some other way", () => {
  it.each([
    ["assigned directly", (d: DemoData) => assignVisit(d, "v-01", "c-mikko", { lang: "fi" }), "filled"],
    ["shifted", (d: DemoData) => shiftVisit(d, "v-01", 600), "withdrawn"],
    ["moved to another day", (d: DemoData) => moveToAnotherDay(d, "v-01"), "withdrawn"],
    ["escalated", (d: DemoData) => escalateVisit(d, "v-01"), "withdrawn"],
    ["withdrawn by the dispatcher", (d: DemoData) => applyCommand(d, { type: "withdrawOffers", visitId: "v-01" }, T0), "withdrawn"],
  ] as const)("%s -> %s", (_what, action, status) => {
    const d = ok(action(offered()));
    expect(d.offers.map((o) => o.status)).toEqual([status, status, status]);
  });

  it("a cleaner reported sick has her open offers withdrawn", () => {
    const d = ok(reportSick(offered(), "c-elina"));
    expect(d.offers.map((o) => o.status)).toEqual(["open", "withdrawn", "open"]);
  });

  it("withdrawing with nothing open is refused", () => {
    expect(err(applyCommand(offered(), { type: "withdrawOffers", visitId: "v-02" }, T0))).toEqual({ code: "NO_OPEN_OFFERS" });
  });
});

describe("expireOffers", () => {
  it("expires only what is due, once, with one log entry per visit", () => {
    const d0 = offered();
    expect(ok(expireOffers(d0, T0 + 14 * MIN)).offers.every((o) => o.status === "open")).toBe(true);
    const d1 = ok(expireOffers(d0, T0 + OFFER_MINUTES * MIN));
    expect(d1.offers.every((o) => o.status === "expired")).toBe(true);
    expect(d1.log.filter((l) => l.type === "offer_expired")).toHaveLength(1);
    expect(ok(expireOffers(d1, T0 + 60 * MIN)).log).toEqual(d1.log);
  });

  it("is housekeeping, not an undo step, in the local store", async () => {
    const store = createStore(memoryStorage(offered()));
    await store.dispatch({ type: "expireOffers" }); // Date.now() is long after T0
    expect(store.getState().data.offers.every((o) => o.status === "expired")).toBe(true);
    expect(store.getState().canUndo).toBe(false);
  });
});

describe("offer view helpers", () => {
  it("visitOffers: open round with time left, then the outcome", () => {
    const d = offered();
    expect(visitOffers(d, "v-01", T0)).toMatchObject({ expiresAtMs: T0 + 15 * MIN, outcome: null });
    expect(visitOffers(d, "v-01", T0).open).toHaveLength(3);
    // Time is up even before anyone marked it: shown as expired.
    expect(visitOffers(d, "v-01", T0 + 15 * MIN)).toMatchObject({ open: [], outcome: "expired" });
    let all = d;
    for (const [id, who] of [["o-1", "c-mikko"], ["o-2", "c-elina"], ["o-3", "c-ville"]] as const) all = ok(declineOffer(all, id, who, T0));
    expect(visitOffers(all, "v-01", T0).outcome).toBe("allDeclined");
    expect(visitOffers(ok(acceptOffer(d, "o-1", "c-mikko", T0)), "v-01", T0).outcome).toBeNull();
    expect(visitOffers(d, "v-02", T0)).toEqual({ round: [], open: [], expiresAtMs: null, outcome: null });
  });

  it("minutesLeft and nextOfferExpiry", () => {
    expect(minutesLeft(T0 + 15 * MIN, T0)).toBe(15);
    expect(minutesLeft(T0 + 30_000, T0)).toBe(0);
    expect(minutesLeft(T0, T0 + MIN)).toBe(0);
    expect(nextOfferExpiry(createDemoData(), T0)).toBeNull();
    expect(nextOfferExpiry(offered(), T0)).toBe(T0 + 15 * MIN);
    expect(nextOfferExpiry(offered(), T0 + 20 * MIN)).toBe(T0 + 20 * MIN); // overdue = now
  });

  it("openOffersFor lists only her answerable offers", () => {
    const d = offered();
    expect(openOffersFor(d, "c-mikko", T0).map((m) => [m.offer.id, m.view.customer.name])).toEqual([["o-1", "Perhe Aaltonen"]]);
    expect(openOffersFor(d, "c-mikko", T0 + 15 * MIN)).toEqual([]);
    expect(openOffersFor(d, "c-aino", T0)).toEqual([]);
  });
});

describe("commandToRpc for offers and supervisor actions", () => {
  it("sends one SMS body per cleaner, in the same order", () => {
    const sick = ok(reportSick(createDemoData(), "c-aino"));
    const cmd: Command = { type: "offer", visitId: "v-01", cleanerIds: ["c-mikko", "c-elina"], lang: "fi" };
    const call = commandToRpc(cmd, ok(applyCommand(sick, cmd, T0)));
    expect(call.fn).toBe("create_offers");
    expect(call.args.p_cleaner_ids).toEqual(["c-mikko", "c-elina"]);
    const bodies = call.args.p_sms_bodies as string[];
    expect(bodies[0]).toMatch(/^Hei Mikko!/);
    expect(bodies[1]).toMatch(/^Hei Elina!/);
  });

  it("maps the rest", () => {
    const d = createDemoData();
    expect(commandToRpc({ type: "acceptOffer", offerId: "o-42", cleanerId: "c-mikko" }, d)).toEqual({ fn: "accept_offer", args: { p_offer_id: 42 } });
    expect(commandToRpc({ type: "declineOffer", offerId: "o-7", cleanerId: "c-mikko" }, d)).toEqual({ fn: "decline_offer", args: { p_offer_id: 7 } });
    expect(commandToRpc({ type: "withdrawOffers", visitId: "v-01" }, d)).toEqual({ fn: "withdraw_offers", args: { p_visit_id: "v-01" } });
    expect(commandToRpc({ type: "expireOffers" }, d)).toEqual({ fn: "expire_offers", args: {} });
    expect(commandToRpc({ type: "approveOverride", visitId: "v-03" }, d)).toEqual({ fn: "approve_override", args: { p_visit_id: "v-03" } });
    expect(commandToRpc({ type: "resolveEscalation", visitId: "v-02", outcome: "external", lang: "fi" }, d)).toEqual({
      fn: "resolve_escalation",
      args: { p_visit_id: "v-02", p_outcome: "external", p_customer_body: null },
    });
    expect(offerDbId("o-123")).toBe(123);
  });

  it("reject and cancel send the locally written message along", () => {
    const day = supervisorDay();
    const reject: Command = { type: "rejectOverride", visitId: "v-03", lang: "fi" };
    const r = commandToRpc(reject, ok(applyCommand(day, reject, T0)));
    expect(r.fn).toBe("reject_override");
    expect(r.args.p_sms_body).toMatch(/^Hei Leena!/);
    const cancel: Command = { type: "resolveEscalation", visitId: "v-02", outcome: "cancelled", lang: "fi" };
    const c = commandToRpc(cancel, ok(applyCommand(day, cancel, T0)));
    expect(c.args).toMatchObject({ p_outcome: "cancelled" });
    expect(c.args.p_customer_body).toMatch(/^Hei Tapio Rantanen! Joudumme/);
  });
});

// ---------------------------------------------------------------------------
// Supervisor
// ---------------------------------------------------------------------------

/** Aino sick; v-03 to Leena with an override; v-02 escalated. */
function supervisorDay(): DemoData {
  let d = ok(reportSick(createDemoData(), "c-aino"));
  d = ok(assignVisit(d, "v-03", "c-leena", { overrideReason: "Tuttu asiakas", lang: "fi" }));
  return ok(escalateVisit(d, "v-02", "Soita asiakkaalle"));
}

describe("supervisor decisions", () => {
  it("approve: the override counts as covered and remembers the approval", () => {
    const d = ok(approveOverride(supervisorDay(), "v-03"));
    expect(d.visits.find((v) => v.id === "v-03")).toMatchObject({ status: "covered", cleanerId: "c-leena", overrideApproved: true });
    expect(d.log[0]).toMatchObject({ type: "override_approved", visitId: "v-03", cleanerId: "c-leena" });
    expect(err(approveOverride(d, "v-03"))).toEqual({ code: "NOT_ASSIGNABLE", status: "covered" });
  });

  it("reject: back to uncovered, with an SMS draft to the cleaner", () => {
    const d = ok(rejectOverride(supervisorDay(), "v-03", { lang: "fi" }));
    expect(d.visits.find((v) => v.id === "v-03")).toMatchObject({ status: "uncovered", cleanerId: null, originalCleanerId: "c-aino" });
    expect(d.visits.find((v) => v.id === "v-03")?.overrideReason).toBeUndefined();
    expect(d.outbox[0]).toMatchObject({ kind: "sms", recipientName: "Leena Virtanen" });
    expect(d.outbox[0]!.body).toMatch(/ei kuulu enää sinulle/);
    expect(err(rejectOverride(createDemoData(), "v-03"))).toEqual({ code: "NOT_ASSIGNABLE", status: "planned" });
  });

  it("a visit in progress can be approved but not taken away", () => {
    let d = ok(applyCommand(createDemoData(), { type: "checkIn", visitId: "v-01", cleanerId: "c-aino" }, T0));
    d = ok(reportSick(d, "c-aino"));
    expect(err(rejectOverride(d, "v-01"))).toEqual({ code: "ALREADY_STARTED" });
    expect(ok(approveOverride(d, "v-01")).visits.find((v) => v.id === "v-01")?.status).toBe("covered");
  });

  it("escalations: outside substitute, or cancelled with a customer message", () => {
    const ext = ok(resolveEscalation(supervisorDay(), "v-02", "external"));
    expect(ext.visits.find((v) => v.id === "v-02")?.status).toBe("external");
    expect(ext.log[0]).toMatchObject({ type: "external", visitId: "v-02" });
    const cancelled = ok(resolveEscalation(supervisorDay(), "v-02", "cancelled", { lang: "en" }));
    expect(cancelled.outbox[0]).toMatchObject({ kind: "customer", recipientName: "Tapio Rantanen" });
    expect(cancelled.outbox[0]!.body).toMatch(/cancel today's cleaning at 10:30–13:30/);
    expect(summary(cancelled)).toMatchObject({ cancelled: 1, escalated: 0 });
    expect(err(resolveEscalation(cancelled, "v-02", "external"))).toEqual({ code: "NOT_ASSIGNABLE", status: "cancelled" });
  });
});

describe("supervisor view", () => {
  it("queue: overrides with the broken rule and reason, and flagged visits in progress", () => {
    let d = ok(applyCommand(supervisorDay(), { type: "checkIn", visitId: "v-07", cleanerId: "c-leena" }, T0));
    d = ok(reportSick(d, "c-leena"));
    const q = reviewQueue(d);
    expect(q.map((i) => [i.view.visit.id, i.kind, i.cleaner.id])).toEqual([["v-07", "started", "c-leena"]]);
    // (Leena's override on v-03 went back to uncovered when she fell ill.)
    const q2 = reviewQueue(supervisorDay());
    expect(q2).toHaveLength(1);
    expect(q2[0]).toMatchObject({ kind: "override", reason: "Tuttu asiakas" });
    expect(q2[0]!.violations.map((v) => v.code)).toEqual(["WEEKLY_LIMIT"]);
  });

  it("escalated and resolved lists", () => {
    const d = supervisorDay();
    expect(escalatedVisits(d).map((v) => v.visit.id)).toEqual(["v-02"]);
    const after = ok(moveToAnotherDay(ok(resolveEscalation(d, "v-02", "external")), "v-04"));
    expect(resolvedOtherwise(after).map((v) => [v.visit.id, v.visit.status])).toEqual([
      ["v-02", "external"],
      ["v-04", "moved"],
    ]);
  });

  it("figures: uncovered, overtime, overrides, pending", () => {
    const f = figures(supervisorDay());
    expect(f).toMatchObject({ uncovered: 2, overrides: 1, pending: 1, avgCoverMin: null });
    expect(f.overtimeMin).toBe(30); // Leena: 30 min over her weekly limit
    expect(figures(createDemoData())).toEqual({ uncovered: 0, overtimeMin: 0, overrides: 0, pending: 0, avgCoverMin: null });
  });

  it("figures: average real time from sick report to cover (server timestamps)", () => {
    let d = ok(reportSick(createDemoData(), "c-aino"));
    d = ok(assignVisit(d, "v-01", "c-mikko", { lang: "fi" }));
    d = ok(assignVisit(d, "v-04", "c-elina", { lang: "fi" }));
    // Log is newest first: assign v-04, assign v-01, sick.
    d.log[2]!.createdAt = "2026-12-01T05:00:00Z";
    d.log[1]!.createdAt = "2026-12-01T05:02:00Z";
    d.log[0]!.createdAt = "2026-12-01T05:06:00Z";
    expect(figures(d).avgCoverMin).toBe(4);
  });
});
