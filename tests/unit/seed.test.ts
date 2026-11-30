import { describe, expect, it } from "vitest";
import { createDemoData, DISTRICTS, WORKDAY_END_MIN, WORKDAY_START_MIN } from "@/lib/seed";
import { conflictsWithTravel, parseTime, visitEnd } from "@/lib/time";
import type { DemoData, Visit } from "@/lib/types";

const data = createDemoData();
const byId = <T extends { id: string }>(list: T[], id: string) => {
  const found = list.find((x) => x.id === id);
  if (!found) throw new Error(`missing ${id}`);
  return found;
};
const visitsOf = (d: DemoData, cleanerId: string) => d.visits.filter((v) => v.cleanerId === cleanerId);
const minutesToday = (d: DemoData, cleanerId: string) =>
  visitsOf(d, cleanerId).reduce((sum, v) => sum + v.durationMin, 0);

/**
 * Minimal rule check used only to prove the seed sets up each scenario.
 * The real rule engine (step 3) is tested separately.
 */
function blockers(d: DemoData, visit: Visit, cleanerId: string): string[] {
  const c = byId(d.cleaners, cleanerId);
  const out: string[] = [];
  if (d.absences.some((a) => a.cleanerId === cleanerId)) out.push("ABSENT");
  if (!visit.requiredSkills.every((s) => c.skills.includes(s))) out.push("SKILL");
  if (visitsOf(d, cleanerId).some((o) => o.id !== visit.id && conflictsWithTravel(d.travel, o, visit))) out.push("OVERLAP");
  if (c.workedThisWeekMin + minutesToday(d, cleanerId) + visit.durationMin > c.weeklyMaxMin) out.push("WEEKLY_LIMIT");
  if (visit.startMin - c.prevShiftEndMin < 11 * 60) out.push("DAILY_REST");
  return out;
}

/** Cleaners (other than the visit's own) who pass every rule. */
function eligible(d: DemoData, visit: Visit): string[] {
  return d.cleaners
    .filter((c) => c.id !== visit.cleanerId && blockers(d, visit, c.id).length === 0)
    .map((c) => c.id)
    .sort();
}

describe("seed integrity", () => {
  it("has the planned amounts of fictional data", () => {
    expect(data.cleaners).toHaveLength(8);
    expect(data.customers).toHaveLength(16);
    expect(data.visits).toHaveLength(16);
    expect(data.districts).toHaveLength(8);
    expect(data.absences).toEqual([]);
  });

  it("uses unique ids", () => {
    for (const list of [data.cleaners, data.customers, data.visits]) {
      expect(new Set(list.map((x) => x.id)).size).toBe(list.length);
    }
  });

  it("only references existing customers, cleaners and districts", () => {
    const districtIds = new Set(DISTRICTS.map((d) => d.id));
    for (const v of data.visits) {
      const customer = byId(data.customers, v.customerId);
      expect(v.district).toBe(customer.district);
      expect(districtIds.has(v.district)).toBe(true);
      if (v.cleanerId) byId(data.cleaners, v.cleanerId);
    }
    for (const c of data.cleaners) {
      for (const k of c.knownCustomerIds) byId(data.customers, k);
    }
    for (const k of data.customers) {
      if (k.preferredCleanerId) byId(data.cleaners, k.preferredCleanerId);
    }
  });

  it("only uses unused fictional phone ranges", () => {
    for (const c of data.cleaners) expect(c.phone).toMatch(/^\+358 40 000 00\d{2}$/);
    for (const k of data.customers) expect(k.phone).toMatch(/^\+358 50 000 00\d{2}$/);
  });

  it("has a complete, symmetric travel matrix", () => {
    for (const a of DISTRICTS) {
      for (const b of DISTRICTS) {
        const min = data.travel[a.id][b.id];
        expect(min, `${a.id}->${b.id}`).toBeGreaterThan(0);
        expect(min).toBe(data.travel[b.id][a.id]);
      }
    }
  });

  it("starts from a valid plan: everyone can do all their own visits", () => {
    for (const c of data.cleaners) {
      for (const v of visitsOf(data, c.id)) {
        expect(blockers(data, v, c.id), `${c.id} ${v.id}`).toEqual([]);
      }
    }
  });

  it("keeps every visit after 'now' and inside the working day", () => {
    for (const v of data.visits) {
      expect(v.startMin).toBeGreaterThanOrEqual(Math.max(data.nowMin, WORKDAY_START_MIN));
      expect(visitEnd(v)).toBeLessThanOrEqual(WORKDAY_END_MIN);
      expect(v.status).toBe("planned");
    }
  });

  it("returns an independent copy each time", () => {
    const a = createDemoData();
    a.visits[0]!.cleanerId = null;
    expect(createDemoData().visits[0]!.cleanerId).toBe("c-aino");
  });
});

describe("seed scenarios (Aino reports sick)", () => {
  /** State right after Aino is reported sick: her visits are unassigned. */
  const afterAinoSick = (): DemoData => {
    const d = createDemoData();
    d.absences.push({ cleanerId: "c-aino", atMin: d.nowMin });
    for (const v of visitsOf(d, "c-aino")) {
      v.originalCleanerId = "c-aino";
      v.cleanerId = null;
      v.status = "uncovered";
    }
    return d;
  };

  it("Aino has 4 visits", () => {
    expect(visitsOf(data, "c-aino").map((v) => v.id)).toEqual(["v-01", "v-02", "v-03", "v-04"]);
  });

  it("A: v-01 has several eligible candidates, Mikko knows the customer", () => {
    const d = afterAinoSick();
    expect(eligible(d, byId(d.visits, "v-01"))).toEqual(["c-elina", "c-mikko", "c-ville"]);
    expect(byId(d.cleaners, "c-mikko").knownCustomerIds).toContain("k-01");
  });

  it("B: Tuomas is blocked only by the 11 h rest rule for v-01", () => {
    const d = afterAinoSick();
    expect(blockers(d, byId(d.visits, "v-01"), "c-tuomas")).toEqual(["DAILY_REST"]);
  });

  it("C: the move-out visit v-02 has no candidate, but fits Jari at 12:30", () => {
    const d = afterAinoSick();
    const v2 = byId(d.visits, "v-02");
    expect(eligible(d, v2)).toEqual([]);
    expect(blockers(d, v2, "c-jari")).toEqual(["OVERLAP"]);

    const fitsAt = (start: string) => blockers(d, { ...v2, startMin: parseTime(start) }, "c-jari").length === 0;
    expect(fitsAt("12:30")).toBe(true);
    // No other half-hour slot inside the working day works.
    const slots: string[] = [];
    for (let m = d.nowMin; m + v2.durationMin <= WORKDAY_END_MIN; m += 30) {
      if (blockers(d, { ...v2, startMin: m }, "c-jari").length === 0) slots.push(String(m));
    }
    expect(slots).toEqual([String(parseTime("12:30"))]);
  });

  it("D: Leena (knows the customer) would go 30 min over her weekly limit on v-03; Elina is eligible", () => {
    const d = afterAinoSick();
    const v3 = byId(d.visits, "v-03");
    const leena = byId(d.cleaners, "c-leena");
    expect(blockers(d, v3, "c-leena")).toEqual(["WEEKLY_LIMIT"]);
    expect(leena.workedThisWeekMin + minutesToday(d, "c-leena") + v3.durationMin - leena.weeklyMaxMin).toBe(30);
    expect(leena.knownCustomerIds).toContain(v3.customerId);
    expect(eligible(d, v3)).toEqual(["c-elina"]);
  });

  it("E: v-04 has many eligible candidates", () => {
    const d = afterAinoSick();
    expect(eligible(d, byId(d.visits, "v-04"))).toEqual(["c-elina", "c-leena", "c-mikko", "c-sanna"]);
  });

  it("F: if Mikko takes v-01 and then reports sick, v-01 is uncovered again with his own visits", () => {
    const d = afterAinoSick();
    const v1 = byId(d.visits, "v-01");
    v1.cleanerId = "c-mikko";
    v1.status = "covered";
    expect(blockers(d, v1, "c-mikko")).toEqual([]);

    const affected = visitsOf(d, "c-mikko").map((v) => v.id).sort();
    expect(affected).toEqual(["v-01", "v-05", "v-06"]);
  });
});
