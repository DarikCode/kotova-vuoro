import { describe, expect, it } from "vitest";
import {
  checkAssignment,
  currentProblems,
  DEFAULT_TRAVEL_MIN,
  rankCleaners,
  travelMin,
  weekMinutes,
  type PlanCleaner,
  type PlanContext,
  type PlanVisit,
} from "@/lib/assign";

const at = (date: string, clock: string) => Date.parse(`${date}T${clock}:00Z`);

function visit(id: string, date: string, start: string, durationMin: number, extra: Partial<PlanVisit> = {}): PlanVisit {
  const s = at(date, start);
  return {
    id,
    siteId: `site-${id}`,
    onDate: date,
    start: s,
    end: s + durationMin * 60_000,
    durationMin,
    areaId: "kallio",
    cleanerId: null,
    cancelled: false,
    requiredSkillIds: [],
    preferredIds: [],
    blockedIds: [],
    ...extra,
  };
}

function cleaner(id: string, name: string, extra: Partial<PlanCleaner> = {}): PlanCleaner {
  return {
    id,
    name,
    homeAreaId: "kallio",
    skillIds: [],
    weeklyMaxMin: 2400,
    dailyMaxMin: 600,
    employmentStart: null,
    employmentEnd: null,
    ...extra,
  };
}

const TRAVEL: Record<string, number> = { "kallio|toolo": 25, "toolo|kallio": 25, "kallio|kallio": 5 };
const ctxOf = (visits: PlanVisit[], cleaners: PlanCleaner[]): PlanContext => ({
  visits,
  cleaners,
  travel: (a, b) => TRAVEL[`${a}|${b}`],
});

const codes = (c: { problems: { code: string }[] }) => c.problems.map((p) => p.code);

describe("travel", () => {
  it("uses the entered time, a default between unknown areas, and nothing within one area", () => {
    const ctx = ctxOf([], []);
    expect(travelMin(ctx, "kallio", "toolo")).toBe(25);
    expect(travelMin(ctx, "kallio", "pasila")).toBe(DEFAULT_TRAVEL_MIN);
    expect(travelMin(ctx, "kallio", "kallio")).toBe(5);
    expect(travelMin(ctx, "pasila", "pasila")).toBe(0);
    expect(travelMin(ctx, null, null)).toBe(0);
    expect(travelMin(ctx, null, "kallio")).toBe(DEFAULT_TRAVEL_MIN);
  });
});

describe("hard rules", () => {
  it("a free cleaner with the right skills is fine", () => {
    const v = visit("a", "2026-12-08", "08:00", 120, { requiredSkillIds: ["windows"] });
    const check = checkAssignment(ctxOf([v], [cleaner("aino", "Aino", { skillIds: ["windows"] })]), v, "aino");
    expect(check).toEqual({ ok: true, overridable: false, problems: [] });
  });

  it("missing skills, a blocked person and employment dates exclude", () => {
    const v = visit("a", "2026-12-08", "08:00", 120, { requiredSkillIds: ["windows", "pets"], blockedIds: ["aino"] });
    const c = cleaner("aino", "Aino", { skillIds: ["pets"], employmentEnd: "2026-12-07" });
    const check = checkAssignment(ctxOf([v], [c]), v, "aino");
    expect(codes(check)).toEqual(["SKILL", "BLOCKED", "EMPLOYMENT"]);
    expect(check.problems[0]).toMatchObject({ missing: ["windows"] });
    expect(check.overridable).toBe(false);
    const early = cleaner("aino", "Aino", { employmentStart: "2026-12-09" });
    expect(codes(checkAssignment(ctxOf([v], [early]), visit("b", "2026-12-08", "08:00", 60), "aino"))).toEqual(["EMPLOYMENT"]);
  });

  it("someone who is away cannot take visits on those days", () => {
    const v = visit("a", "2026-12-08", "08:00", 60);
    const ctx = { ...ctxOf([v], [cleaner("aino", "Aino")]), absences: [{ cleanerId: "aino", from: "2026-12-07", to: "2026-12-08" }] };
    expect(codes(checkAssignment(ctx, v, "aino"))).toEqual(["ABSENT"]);
    expect(checkAssignment(ctx, visit("b", "2026-12-09", "08:00", 60), "aino").ok).toBe(true);
  });

  it("someone who is not a cleaner cannot take visits", () => {
    const v = visit("a", "2026-12-08", "08:00", 60);
    expect(checkAssignment(ctxOf([v], []), v, "ghost").problems[0]?.code).toBe("EMPLOYMENT");
  });

  it("visits clash when there is no time to travel between them", () => {
    const first = visit("a", "2026-12-08", "08:00", 120, { cleanerId: "aino" });
    const tight = visit("b", "2026-12-08", "10:15", 60, { areaId: "toolo" });
    const roomy = visit("c", "2026-12-08", "10:30", 60, { areaId: "toolo" });
    const before = visit("d", "2026-12-08", "06:00", 100, { areaId: "toolo" });
    const ctx = ctxOf([first, tight, roomy, before], [cleaner("aino", "Aino")]);
    expect(checkAssignment(ctx, tight, "aino").problems[0]).toEqual({ code: "OVERLAP", hard: true, withVisitId: "a", travelMin: 25 });
    expect(checkAssignment(ctx, roomy, "aino").ok).toBe(true);
    expect(codes(checkAssignment(ctx, before, "aino"))).toEqual(["OVERLAP"]);
  });

  it("cancelled visits do not count", () => {
    const gone = visit("a", "2026-12-08", "08:00", 120, { cleanerId: "aino", cancelled: true });
    const v = visit("b", "2026-12-08", "08:00", 120);
    expect(checkAssignment(ctxOf([gone, v], [cleaner("aino", "Aino")]), v, "aino").ok).toBe(true);
  });
});

describe("soft rules", () => {
  it("weekly and daily limits can be crossed with a reason", () => {
    const mine = [
      visit("m1", "2026-12-07", "08:00", 300, { cleanerId: "aino" }),
      visit("m2", "2026-12-08", "08:00", 240, { cleanerId: "aino" }),
      visit("next", "2026-12-14", "08:00", 480, { cleanerId: "aino" }), // next week: not counted
    ];
    const v = visit("b", "2026-12-08", "13:00", 120);
    const c = cleaner("aino", "Aino", { weeklyMaxMin: 600, dailyMaxMin: 300 });
    const ctx = ctxOf([...mine, v], [c]);
    expect(weekMinutes(ctx, "aino", "2026-12-10")).toBe(540);
    const check = checkAssignment(ctx, v, "aino");
    expect(check.problems).toEqual([
      { code: "WEEKLY_LIMIT", hard: false, overByMin: 60 },
      { code: "DAILY_LIMIT", hard: false, overByMin: 60 },
    ]);
    expect(check).toMatchObject({ ok: false, overridable: true });
  });

  it("needs eleven hours of rest before and after the working day", () => {
    const lateMonday = visit("a", "2026-12-07", "19:00", 180, { cleanerId: "aino" }); // ends 22:00
    const earlyWed = visit("c", "2026-12-09", "06:00", 60, { cleanerId: "aino" });
    const ctx = ctxOf([lateMonday, earlyWed], [cleaner("aino", "Aino")]);
    expect(checkAssignment(ctx, visit("b", "2026-12-08", "08:00", 60), "aino").problems).toEqual([{ code: "DAILY_REST", hard: false, restMin: 600 }]);
    expect(checkAssignment(ctx, visit("b", "2026-12-08", "09:00", 60), "aino").ok).toBe(true);
    expect(checkAssignment(ctx, visit("b", "2026-12-08", "19:00", 60), "aino").problems).toEqual([{ code: "DAILY_REST", hard: false, restMin: 600 }]);
  });
});

describe("ranking", () => {
  it("puts close, familiar cleaners with room first and explains the rest", () => {
    const v = visit("v", "2026-12-08", "12:00", 120, { areaId: "toolo", preferredIds: ["leena"], requiredSkillIds: ["pets"], cleanerId: "jussi" });
    const leenaBefore = visit("l1", "2026-12-08", "08:00", 120, { cleanerId: "leena", areaId: "toolo" });
    const timoBusy = visit("t1", "2026-12-08", "11:00", 120, { cleanerId: "timo" });
    const cleaners = [
      cleaner("jussi", "Jussi", { skillIds: ["pets"] }),
      cleaner("leena", "Leena", { skillIds: ["pets"], homeAreaId: "kallio" }),
      cleaner("aino", "Aino", { skillIds: ["pets"] }),
      cleaner("sanna", "Sanna", { skillIds: ["pets"], weeklyMaxMin: 60 }),
      cleaner("timo", "Timo", { skillIds: ["pets"] }),
      cleaner("hanna", "Hanna"),
    ];
    const ctx = ctxOf([v, leenaBefore, timoBusy], cleaners);
    const r = rankCleaners(ctx, v);
    expect(r.eligible.map((c) => c.cleanerId)).toEqual(["leena", "aino"]);
    expect(r.eligible[0]).toMatchObject({ isPreferred: true, fromHome: false, travelMin: 0, knowsSite: false });
    expect(r.eligible[1]).toMatchObject({ fromHome: true, travelMin: 25 });
    expect(r.eligible[0]!.score).toBeGreaterThan(r.eligible[1]!.score);
    expect(r.overridable.map((c) => c.cleanerId)).toEqual(["sanna"]);
    expect(r.excluded.map((c) => c.cleanerId)).toEqual(["hanna", "timo"]);
  });

  it("knowing the site counts like being preferred", () => {
    const earlier = visit("e", "2026-12-07", "08:00", 60, { cleanerId: "aino", siteId: "home" });
    const v = visit("v", "2026-12-08", "08:00", 60, { siteId: "home" });
    const r = rankCleaners(ctxOf([earlier, v], [cleaner("aino", "Aino"), cleaner("leena", "Leena")]), v);
    expect(r.eligible[0]).toMatchObject({ cleanerId: "aino", knowsSite: true });
  });

  it("reports problems with the visit as planned now", () => {
    const a = visit("a", "2026-12-08", "08:00", 120, { cleanerId: "aino" });
    const b = visit("b", "2026-12-08", "09:00", 60, { cleanerId: "aino" });
    const ctx = ctxOf([a, b], [cleaner("aino", "Aino")]);
    expect(currentProblems(ctx, b).map((p) => p.code)).toEqual(["OVERLAP"]);
    expect(currentProblems(ctx, visit("c", "2026-12-08", "08:00", 60))).toEqual([]);
  });
});
