import { describe, expect, it } from "vitest";
import {
  acceptOffer,
  approveOverride,
  assignVisit,
  createOffers,
  rejectOverride,
  resolveEscalation,
  checkRules,
  cleanerSmsText,
  customerNoticeText,
  escalateVisit,
  findConflicts,
  getCleaner,
  getVisit,
  moveToAnotherDay,
  rankCandidates,
  reportSick,
  shiftVisit,
  suggestTimeShifts,
  summary,
  uncoveredVisits,
  type ActionResult,
  type RuleCode,
} from "@/engine/logic";
import { createDemoData, WORKDAY_END_MIN } from "@/engine/seed";
import { parseTime } from "@/engine/time";
import type { DemoData, Visit } from "@/engine/types";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function ok(result: ActionResult): DemoData {
  if (!result.ok) throw new Error(`expected ok, got ${JSON.stringify(result.error)}`);
  expect(findConflicts(result.data), "invariant: no double booking, no absent holders").toEqual([]);
  return result.data;
}

function err(result: ActionResult) {
  if (result.ok) throw new Error("expected an error");
  return result.error;
}

const codes = (d: DemoData, visit: Visit, cleanerId: string): RuleCode[] =>
  checkRules(d, visit, cleanerId).violations.map((v) => v.code);

const ids = (list: { cleanerId: string }[]) => list.map((c) => c.cleanerId);

/** A free cleaner with every skill, at home in Kallio, to test single rules in isolation. */
function withTestCleaner(patch: Partial<DemoData["cleaners"][number]> = {}): DemoData {
  const d = createDemoData();
  d.cleaners.push({
    id: "c-test",
    name: "Testi Siivooja",
    phone: "+358 40 000 0099",
    skills: ["basic", "windows", "moveout", "deep", "pets"],
    homeDistrict: "kallio",
    weeklyMaxMin: 2250,
    workedThisWeekMin: 0,
    prevShiftEndMin: parseTime("16:00") - 1440,
    knownCustomerIds: [],
    ...patch,
  });
  return d;
}

function visitFor(d: DemoData, cleanerId: string, start: string, durationMin: number, district: Visit["district"] = "kallio"): Visit {
  const v: Visit = {
    id: `v-t${d.visits.length + 1}`,
    customerId: "k-01",
    district,
    startMin: parseTime(start),
    durationMin,
    requiredSkills: ["basic"],
    cleanerId,
    status: "planned",
  };
  d.visits.push(v);
  return v;
}

const ainoSick = () => ok(reportSick(createDemoData(), "c-aino"));

// ---------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------

describe("checkRules", () => {
  it("passes a free, qualified cleaner", () => {
    const d = withTestCleaner();
    const v = visitFor(d, "", "12:00", 60);
    expect(checkRules(d, v, "c-test")).toEqual({ eligible: true, overridable: false, violations: [] });
  });

  it("ABSENT: a sick cleaner is never eligible and cannot be overridden", () => {
    const d = ok(reportSick(withTestCleaner(), "c-test"));
    const r = checkRules(d, getVisit(d, "v-01"), "c-test");
    expect(r.violations.map((v) => v.code)).toEqual(["ABSENT"]);
    expect(r.overridable).toBe(false);
  });

  it("SKILL: reports exactly the missing skills", () => {
    const d = withTestCleaner({ skills: ["basic"] });
    const v = { ...visitFor(d, "", "12:00", 60), requiredSkills: ["basic", "pets", "windows"] as Visit["requiredSkills"] };
    expect(checkRules(d, v, "c-test").violations).toEqual([{ code: "SKILL", overridable: false, missing: ["pets", "windows"] }]);
  });

  describe("OVERLAP (includes travel time)", () => {
    it("blocks a direct overlap", () => {
      const d = withTestCleaner();
      visitFor(d, "c-test", "10:00", 120);
      expect(codes(d, visitFor(d, "", "11:00", 60), "c-test")).toEqual(["OVERLAP"]);
    });

    it("blocks a gap shorter than the travel time (Kallio -> Pasila 12 min)", () => {
      const d = withTestCleaner();
      visitFor(d, "c-test", "10:00", 120, "kallio");
      const v = visitFor(d, "", "12:11", 60, "pasila");
      expect(checkRules(d, v, "c-test").violations).toEqual([
        { code: "OVERLAP", overridable: false, withVisitId: "v-t17", travelMin: 12 },
      ]);
    });

    it("allows back-to-back visits with exactly enough travel time", () => {
      const d = withTestCleaner();
      visitFor(d, "c-test", "10:00", 120, "kallio");
      expect(codes(d, visitFor(d, "", "12:12", 60, "pasila"), "c-test")).toEqual([]);
    });

    it("ignores the visit being checked itself", () => {
      const d = withTestCleaner();
      const own = visitFor(d, "c-test", "10:00", 120);
      expect(codes(d, own, "c-test")).toEqual([]);
    });
  });

  describe("WEEKLY_LIMIT", () => {
    it("allows ending exactly at the limit", () => {
      const d = withTestCleaner({ weeklyMaxMin: 1500, workedThisWeekMin: 1440 });
      expect(codes(d, visitFor(d, "", "12:00", 60), "c-test")).toEqual([]);
    });

    it("1 minute over is an overridable violation with the exact amount", () => {
      const d = withTestCleaner({ weeklyMaxMin: 1500, workedThisWeekMin: 1441 });
      const r = checkRules(d, visitFor(d, "", "12:00", 60), "c-test");
      expect(r.violations).toEqual([{ code: "WEEKLY_LIMIT", overridable: true, overByMin: 1 }]);
      expect(r.overridable).toBe(true);
      expect(r.eligible).toBe(false);
    });

    it("counts the cleaner's other visits today", () => {
      const d = withTestCleaner({ weeklyMaxMin: 1500, workedThisWeekMin: 1380 });
      visitFor(d, "c-test", "08:00", 60);
      expect(codes(d, visitFor(d, "", "12:00", 61), "c-test")).toEqual(["WEEKLY_LIMIT"]);
    });
  });

  describe("DAILY_REST (11 h)", () => {
    it("10 h 59 min of rest is an overridable violation", () => {
      const d = withTestCleaner({ prevShiftEndMin: parseTime("21:01") - 1440 });
      const r = checkRules(d, visitFor(d, "", "08:00", 60), "c-test");
      expect(r.violations).toEqual([{ code: "DAILY_REST", overridable: true, restMin: 659 }]);
    });

    it("exactly 11 h of rest is fine", () => {
      const d = withTestCleaner({ prevShiftEndMin: parseTime("21:00") - 1440 });
      expect(codes(d, visitFor(d, "", "08:00", 60), "c-test")).toEqual([]);
    });

    it("measures from today's first visit, which may be an existing one", () => {
      const d = withTestCleaner({ prevShiftEndMin: parseTime("22:00") - 1440 });
      visitFor(d, "c-test", "08:00", 60); // already too early: 10 h rest
      expect(codes(d, visitFor(d, "", "14:00", 60), "c-test")).toEqual(["DAILY_REST"]);
    });
  });

  it("is not overridable when a hard and a soft rule both fail", () => {
    const d = withTestCleaner({ skills: [], weeklyMaxMin: 60, workedThisWeekMin: 60 });
    const r = checkRules(d, visitFor(d, "", "12:00", 60), "c-test");
    expect(r.violations.map((v) => v.code)).toEqual(["SKILL", "WEEKLY_LIMIT"]);
    expect(r.overridable).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Ranking
// ---------------------------------------------------------------------------

describe("rankCandidates", () => {
  it("scenario A + B: v-01 ranks Mikko first, shows Tuomas as an override, excludes the rest", () => {
    const d = ainoSick();
    const r = rankCandidates(d, getVisit(d, "v-01"));
    expect(ids(r.eligible)).toEqual(["c-mikko", "c-elina", "c-ville"]);
    expect(ids(r.overridable)).toEqual(["c-tuomas"]);
    expect(ids(r.excluded).sort()).toEqual(["c-aino", "c-jari", "c-leena", "c-sanna"]);

    const mikko = r.eligible[0]!;
    expect(mikko.knowsCustomer).toBe(true);
    expect(mikko.fromDistrict).toBe("pasila");
    expect(mikko.fromHome).toBe(true);
    expect(mikko.travelMin).toBe(12);
  });

  it("scenario D: v-03 has Elina eligible and Leena (knows the customer) as a weekly-limit override", () => {
    const d = ainoSick();
    const r = rankCandidates(d, getVisit(d, "v-03"));
    expect(ids(r.eligible)).toEqual(["c-elina"]);
    expect(ids(r.overridable)).toEqual(["c-leena"]);
    expect(r.overridable[0]!.violations).toEqual([{ code: "WEEKLY_LIMIT", overridable: true, overByMin: 30 }]);
    expect(r.overridable[0]!.knowsCustomer).toBe(true);
  });

  it("score breakdown always adds up to the score, and stays within 0..100", () => {
    const d = ainoSick();
    for (const v of uncoveredVisits(d)) {
      const r = rankCandidates(d, v);
      for (const c of [...r.eligible, ...r.overridable, ...r.excluded]) {
        expect(c.breakdown.travel + c.breakdown.familiarity + c.breakdown.balance).toBe(c.score);
        expect(c.score).toBeGreaterThanOrEqual(0);
        expect(c.score).toBeLessThanOrEqual(100);
      }
    }
  });

  it("shorter travel ranks higher when everything else is equal", () => {
    const d = createDemoData();
    d.cleaners = [];
    const base = { phone: "+358 40 000 0090", skills: ["basic"] as const, weeklyMaxMin: 2250, workedThisWeekMin: 0, prevShiftEndMin: -480, knownCustomerIds: [] };
    d.cleaners.push({ ...base, skills: ["basic"], id: "c-far", name: "Aaro Kaukainen", homeDistrict: "itakeskus" });
    d.cleaners.push({ ...base, skills: ["basic"], id: "c-near", name: "Bertta Läheinen", homeDistrict: "kallio" });
    d.visits = [];
    const v = visitFor(d, "", "12:00", 60, "kallio");
    expect(ids(rankCandidates(d, v).eligible)).toEqual(["c-near", "c-far"]);
  });

  it("knowing the customer beats a small travel difference", () => {
    const d = createDemoData();
    const base = { phone: "+358 40 000 0090", weeklyMaxMin: 2250, workedThisWeekMin: 0, prevShiftEndMin: -480 };
    d.cleaners = [
      { ...base, skills: ["basic"], id: "c-near", name: "Aaro", homeDistrict: "kallio", knownCustomerIds: [] },
      { ...base, skills: ["basic"], id: "c-known", name: "Bertta", homeDistrict: "pasila", knownCustomerIds: ["k-01"] },
    ];
    d.visits = [];
    const v = visitFor(d, "", "12:00", 60, "kallio");
    expect(ids(rankCandidates(d, v).eligible)).toEqual(["c-known", "c-near"]);
  });

  it("breaks ties by name so the order is always the same", () => {
    const d = createDemoData();
    const twin = { phone: "+358 40 000 0090", skills: ["basic"] as Visit["requiredSkills"], homeDistrict: "kallio" as const, weeklyMaxMin: 2250, workedThisWeekMin: 0, prevShiftEndMin: -480, knownCustomerIds: [] };
    d.cleaners = [
      { ...twin, id: "c-2", name: "Öhman Örjan" },
      { ...twin, id: "c-1", name: "Aalto Anna" },
      { ...twin, id: "c-3", name: "Ärling Äly" },
    ];
    d.visits = [];
    const v = visitFor(d, "", "12:00", 60, "kallio");
    // Finnish alphabet: A < Ä < Ö
    expect(ids(rankCandidates(d, v).eligible)).toEqual(["c-1", "c-3", "c-2"]);
  });

  it("never offers the visit to the cleaner who already has it", () => {
    const d = createDemoData();
    const v = getVisit(d, "v-05");
    const all = rankCandidates(d, v);
    expect([...all.eligible, ...all.overridable, ...all.excluded].map((c) => c.cleanerId)).not.toContain("c-mikko");
  });

  it("travels from the previous visit, not from home, when there is one", () => {
    const d = ainoSick();
    // Mikko is in Kallio until 16:00 (v-06), then goes to Töölö for v-04.
    const mikko = rankCandidates(d, getVisit(d, "v-04")).eligible.find((c) => c.cleanerId === "c-mikko")!;
    expect(mikko.fromDistrict).toBe("kallio");
    expect(mikko.fromHome).toBe(false);
    expect(mikko.travelMin).toBe(18);
  });
});

// ---------------------------------------------------------------------------
// Time shifts
// ---------------------------------------------------------------------------

describe("suggestTimeShifts", () => {
  it("scenario C: the move-out visit only fits at 12:30, with Jari", () => {
    const d = ainoSick();
    expect(suggestTimeShifts(d, "v-02")).toEqual([{ startMin: parseTime("12:30"), candidateIds: ["c-jari"] }]);
  });

  it("only returns slots that really work, inside the working day", () => {
    const d = ainoSick();
    for (const visit of uncoveredVisits(d)) {
      for (const slot of suggestTimeShifts(d, visit.id)) {
        expect(slot.startMin).toBeGreaterThanOrEqual(d.nowMin);
        expect(slot.startMin + visit.durationMin).toBeLessThanOrEqual(WORKDAY_END_MIN);
        expect(slot.startMin).not.toBe(visit.startMin);
        for (const id of slot.candidateIds) {
          expect(checkRules(d, { ...visit, startMin: slot.startMin }, id).eligible).toBe(true);
        }
      }
    }
  });
});

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

describe("reportSick", () => {
  it("unassigns the cleaner's remaining visits and remembers the original cleaner", () => {
    const d = ainoSick();
    expect(uncoveredVisits(d).map((v) => v.id)).toEqual(["v-01", "v-02", "v-03", "v-04"]);
    for (const v of uncoveredVisits(d)) expect(v.originalCleanerId).toBe("c-aino");
    expect(summary(d)).toMatchObject({ uncovered: 4, planned: 12 });
    expect(d.log[0]).toMatchObject({ type: "sick", cleanerId: "c-aino" });
  });

  it("does not change the input data", () => {
    const before = createDemoData();
    const snapshot = structuredClone(before);
    reportSick(before, "c-aino");
    expect(before).toEqual(snapshot);
  });

  it("reporting the same cleaner twice changes nothing but the log", () => {
    const once = ainoSick();
    const twice = ok(reportSick(once, "c-aino"));
    expect(twice.visits).toEqual(once.visits);
    expect(twice.absences).toEqual(once.absences);
    expect(twice.log[0]).toMatchObject({ type: "sick_duplicate" });
  });

  it("flags a visit already in progress instead of reassigning it", () => {
    const d = createDemoData();
    d.nowMin = parseTime("08:30"); // Aino's v-01 (07:45-09:45) has started
    const after = ok(reportSick(d, "c-aino"));
    expect(getVisit(after, "v-01")).toMatchObject({ cleanerId: "c-aino", status: "warning", note: "started" });
    expect(getVisit(after, "v-02").status).toBe("uncovered");
  });

  it("fails for an unknown cleaner", () => {
    expect(err(reportSick(createDemoData(), "c-nobody"))).toEqual({ code: "NOT_FOUND", id: "c-nobody" });
  });
});

describe("assignVisit", () => {
  it("assigns an eligible cleaner, marks it covered and drafts an SMS", () => {
    const d = ok(assignVisit(ainoSick(), "v-01", "c-mikko"));
    expect(getVisit(d, "v-01")).toMatchObject({ cleanerId: "c-mikko", status: "covered" });
    expect(d.outbox[0]).toMatchObject({ kind: "sms", visitId: "v-01", recipientName: "Mikko Salonen", phone: "+358 40 000 0002" });
    expect(d.log[0]).toMatchObject({ type: "assign", visitId: "v-01", cleanerId: "c-mikko" });
  });

  it("rejects a hard-rule violation, even with a reason", () => {
    const e = err(assignVisit(ainoSick(), "v-02", "c-mikko", { overrideReason: "Ei muuta vaihtoehtoa" }));
    expect(e).toMatchObject({ code: "RULE_BLOCKED" });
  });

  it("requires a written reason for an overridable violation", () => {
    const d = ainoSick();
    expect(err(assignVisit(d, "v-03", "c-leena"))).toMatchObject({ code: "OVERRIDE_REASON_REQUIRED" });
    expect(err(assignVisit(d, "v-03", "c-leena", { overrideReason: " ok  " }))).toMatchObject({
      code: "OVERRIDE_REASON_REQUIRED",
    });
  });

  it("accepts an override with a reason, saves it and marks the visit for review", () => {
    const reason = "Asiakas toivoo tuttua siivoojaa, Leena suostui";
    const d = ok(assignVisit(ainoSick(), "v-03", "c-leena", { overrideReason: `  ${reason} ` }));
    expect(getVisit(d, "v-03")).toMatchObject({ cleanerId: "c-leena", status: "warning", overrideReason: reason });
    expect(d.log[0]).toMatchObject({ type: "assign_override", text: reason });
  });

  it("refuses to assign a visit that is already covered (no double booking from a stale screen)", () => {
    const d = ok(assignVisit(ainoSick(), "v-01", "c-mikko"));
    expect(err(assignVisit(d, "v-01", "c-elina"))).toEqual({ code: "NOT_ASSIGNABLE", status: "covered" });
  });

  it("re-checks the rules at assignment time (a stale screen cannot assign a sick cleaner)", () => {
    const d = ainoSick();
    // The dispatcher's screen ranked Elina as eligible for v-01...
    expect(ids(rankCandidates(d, getVisit(d, "v-01")).eligible)).toContain("c-elina");
    // ...but Elina reports sick before the dispatcher clicks "Hyväksy".
    const later = ok(reportSick(d, "c-elina"));
    expect(err(assignVisit(later, "v-01", "c-elina"))).toMatchObject({
      code: "RULE_BLOCKED",
      violations: [{ code: "ABSENT" }],
    });
  });

  it("writes the SMS in the requested language", () => {
    const d = ok(assignVisit(ainoSick(), "v-01", "c-mikko", { lang: "en" }));
    expect(d.outbox[0]!.body).toMatch(/^Hi Mikko!/);
  });
});

describe("shiftVisit, moveToAnotherDay, escalateVisit (no-candidate options)", () => {
  it("shift: moves the visit, keeps it uncovered and drafts a customer notice", () => {
    const d = ok(shiftVisit(ainoSick(), "v-02", parseTime("12:30")));
    expect(getVisit(d, "v-02")).toMatchObject({ startMin: parseTime("12:30"), status: "uncovered" });
    expect(d.outbox[0]).toMatchObject({ kind: "customer", visitId: "v-02", recipientName: "Tapio Rantanen" });
    expect(d.outbox[0]!.body).toContain("10:30 → klo 12:30–15:30");
  });

  it("shift then assign: scenario C can be fully resolved", () => {
    const shifted = ok(shiftVisit(ainoSick(), "v-02", parseTime("12:30")));
    const d = ok(assignVisit(shifted, "v-02", "c-jari"));
    expect(getVisit(d, "v-02")).toMatchObject({ cleanerId: "c-jari", status: "covered" });
  });

  it("shift: rejects times in the past or outside the working day", () => {
    const d = ainoSick();
    expect(err(shiftVisit(d, "v-02", parseTime("06:30")))).toEqual({ code: "IN_THE_PAST" });
    expect(err(shiftVisit(d, "v-02", parseTime("18:00")))).toEqual({ code: "OUTSIDE_WORKDAY" });
  });

  it("move to another day: takes the visit off today's plan and drafts a customer notice", () => {
    const d = ok(moveToAnotherDay(ainoSick(), "v-02"));
    expect(getVisit(d, "v-02")).toMatchObject({ status: "moved", cleanerId: null });
    expect(d.outbox[0]).toMatchObject({ kind: "customer", visitId: "v-02" });
    expect(summary(d).uncovered).toBe(3);
  });

  it("escalate: hands the visit to the supervisor with a note, and it can still be assigned later", () => {
    const d = ok(escalateVisit(ainoSick(), "v-02", "Tarvitaan ulkopuolinen sijainen"));
    expect(getVisit(d, "v-02")).toMatchObject({ status: "escalated", note: "Tarvitaan ulkopuolinen sijainen" });
    const shifted = ok(shiftVisit(d, "v-02", parseTime("12:30")));
    expect(getVisit(ok(assignVisit(shifted, "v-02", "c-jari")), "v-02").status).toBe("covered");
  });

  it("cannot escalate or move a covered visit", () => {
    const d = ok(assignVisit(ainoSick(), "v-01", "c-mikko"));
    expect(err(escalateVisit(d, "v-01"))).toMatchObject({ code: "NOT_ASSIGNABLE" });
    expect(err(moveToAnotherDay(d, "v-01"))).toMatchObject({ code: "NOT_ASSIGNABLE" });
  });
});

// ---------------------------------------------------------------------------
// Full scenarios
// ---------------------------------------------------------------------------

describe("full day scenarios", () => {
  it("covers all of Aino's visits using every path, with no conflicts at any step", () => {
    let d = ainoSick();
    d = ok(assignVisit(d, "v-01", "c-mikko"));
    d = ok(shiftVisit(d, "v-02", parseTime("12:30")));
    d = ok(assignVisit(d, "v-02", "c-jari"));
    d = ok(assignVisit(d, "v-03", "c-leena", { overrideReason: "Tuttu asiakas, Leena suostui ylitöihin" }));
    d = ok(assignVisit(d, "v-04", "c-sanna"));

    expect(summary(d)).toEqual({ planned: 12, covered: 3, uncovered: 0, warning: 1, moved: 0, escalated: 0, external: 0, cancelled: 0 });
    expect(d.outbox.filter((m) => m.kind === "sms")).toHaveLength(4);
    expect(d.outbox.filter((m) => m.kind === "customer")).toHaveLength(1);
  });

  it("scenario F: a second sick report re-opens the visits that cleaner just took over", () => {
    let d = ainoSick();
    d = ok(assignVisit(d, "v-01", "c-mikko"));
    d = ok(reportSick(d, "c-mikko"));

    // Earliest first; v-02 and v-05 both start 10:30 and tie-break by id.
    expect(uncoveredVisits(d).map((v) => v.id)).toEqual(["v-01", "v-02", "v-05", "v-06", "v-03", "v-04"]);
    // v-01 still remembers it was Aino's originally.
    expect(getVisit(d, "v-01").originalCleanerId).toBe("c-aino");
    expect(getVisit(d, "v-05").originalCleanerId).toBe("c-mikko");

    // Neither sick cleaner is offered anything any more.
    for (const v of uncoveredVisits(d)) {
      const offered = [...rankCandidates(d, v).eligible, ...rankCandidates(d, v).overridable].map((c) => c.cleanerId);
      expect(offered).not.toContain("c-aino");
      expect(offered).not.toContain("c-mikko");
    }
    // The next best cleaner for v-01 is now Elina.
    expect(rankCandidates(d, getVisit(d, "v-01")).eligible[0]!.cleanerId).toBe("c-elina");
  });

  it("random sequences of actions never break the invariants", () => {
    // Deterministic pseudo-random walk over the action space.
    let seed = 42;
    const rand = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2 ** 31;
      return seed % n;
    };
    for (let run = 0; run < 25; run++) {
      let d = createDemoData();
      for (let step = 0; step < 30; step++) {
        const cleaner = d.cleaners[rand(d.cleaners.length)]!;
        const visit = d.visits[rand(d.visits.length)]!;
        const results: ActionResult[] = [
          reportSick(d, cleaner.id),
          assignVisit(d, visit.id, cleaner.id, rand(2) ? { overrideReason: "Testisyy pitkä" } : {}),
          shiftVisit(d, visit.id, d.nowMin + 30 * rand(20)),
          moveToAnotherDay(d, visit.id),
          escalateVisit(d, visit.id),
          createOffers(d, visit.id, [cleaner.id], { nowMs: 0 }),
          d.offers.length > 0 ? acceptOffer(d, d.offers[rand(d.offers.length)]!.id, cleaner.id, 1) : reportSick(d, cleaner.id),
          approveOverride(d, visit.id),
          rejectOverride(d, visit.id),
          resolveEscalation(d, visit.id, rand(2) ? "external" : "cancelled"),
        ];
        const r = results[rand(results.length)]!;
        if (r.ok) {
          expect(findConflicts(r.data)).toEqual([]);
          d = r.data;
        }
      }
    }
  });
});

// ---------------------------------------------------------------------------
// Drafts
// ---------------------------------------------------------------------------

describe("message drafts", () => {
  const d = createDemoData();
  const v1 = getVisit(d, "v-01");
  const mikko = getCleaner(d, "c-mikko");

  it.each(["fi", "en"] as const)("cleaner SMS (%s) has first name, time, customer and district", (lang) => {
    const text = cleanerSmsText(d, v1, mikko, lang);
    for (const part of ["Mikko", "07:45–09:45", "Perhe Aaltonen", "Kallio"]) expect(text).toContain(part);
    expect(text).not.toContain("Salonen"); // first name only
  });

  it.each(["fi", "en"] as const)("customer notices (%s) include the old and new time", (lang) => {
    const moved = { ...v1, startMin: parseTime("10:00") };
    const text = customerNoticeText(d, moved, { kind: "time", oldStartMin: v1.startMin }, lang);
    for (const part of ["Perhe Aaltonen", "07:45", "10:00–12:00"]) expect(text).toContain(part);
    expect(customerNoticeText(d, v1, { kind: "day" }, lang)).toContain("07:45–09:45");
  });

  it("never puts the cleaner's or the customer's phone number in the text", () => {
    const text = cleanerSmsText(d, v1, mikko, "fi") + customerNoticeText(d, v1, { kind: "day" }, "fi");
    expect(text).not.toMatch(/\+358/);
  });
});
