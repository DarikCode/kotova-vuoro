import { describe, expect, it } from "vitest";
import { describeError, describeLog, describeViolation, engineTranslator } from "@/engine/describe";
import { engineEn, engineFi } from "@/engine/messages";
import { assignVisit, getVisit, rankCandidates, reportSick, shiftVisit, type Violation } from "@/engine/logic";
import { createDemoData } from "@/engine/seed";
import { parseTime } from "@/engine/time";

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("engine texts", () => {
  it("have the same keys and placeholders in Finnish and English", () => {
    expect(Object.keys(engineEn).sort()).toEqual(Object.keys(engineFi).sort());
    for (const key of Object.keys(engineFi) as (keyof typeof engineFi)[]) {
      expect(engineFi[key].trim()).not.toBe("");
      expect(placeholders(engineEn[key])).toEqual(placeholders(engineFi[key]));
    }
  });
});

describe("explanations", () => {
  const sick = reportSick(createDemoData(), "c-aino");
  if (!sick.ok) throw new Error("setup");
  const d = sick.data;

  it("explains every kind of rule violation in both languages", () => {
    const all: Violation[] = [
      { code: "ABSENT", overridable: false },
      { code: "SKILL", overridable: false, missing: ["moveout", "pets"] },
      { code: "OVERLAP", overridable: false, withVisitId: "v-05", travelMin: 12 },
      { code: "WEEKLY_LIMIT", overridable: true, overByMin: 30 },
      { code: "DAILY_REST", overridable: true, restMin: 585 },
    ];
    expect(all.map((v) => describeViolation(engineTranslator("fi"), d, v))).toEqual([
      "Sairaana tänään",
      "Puuttuu taito: muuttosiivous, lemmikit",
      "Päällekkäin klo 10:30 käynnin kanssa (12 min matka)",
      "Viikkotunnit ylittyvät 30 min",
      "Lepoaikaa vain 9 h 45 min (vaaditaan 11 h)",
    ]);
    for (const v of all) expect(describeViolation(engineTranslator("en"), d, v)).not.toMatch(/\{\w+\}/);
  });

  it("explains real ranking results without leftover placeholders", () => {
    const t = engineTranslator("fi");
    const r = rankCandidates(d, getVisit(d, "v-01"));
    for (const c of [...r.overridable, ...r.excluded]) {
      for (const v of c.violations) expect(describeViolation(t, d, v)).not.toMatch(/\{\w+\}/);
    }
  });

  it("describes action errors", () => {
    const blocked = assignVisit(d, "v-02", "c-mikko");
    if (blocked.ok) throw new Error("expected error");
    expect(describeError(engineTranslator("fi"), d, blocked.error)).toMatch(/^Siivooja ei voi ottaa käyntiä: Puuttuu taito: muuttosiivous/);
    expect(describeError(engineTranslator("en"), d, { code: "IN_THE_PAST" })).toBe("That time has already passed.");
  });

  it("describes activity-log entries", () => {
    const a = assignVisit(d, "v-01", "c-mikko");
    if (!a.ok) throw new Error("setup");
    const s = shiftVisit(a.data, "v-02", parseTime("12:30"));
    if (!s.ok) throw new Error("setup");
    const t = engineTranslator("fi");
    expect(s.data.log.map((e) => describeLog(t, s.data, e))).toEqual([
      "12:30 Tapio Rantanen siirrettiin 10:30 → 12:30",
      "07:45 Perhe Aaltonen → Mikko Salonen",
      "Aino Lehtinen ilmoitettiin sairaaksi",
    ]);
  });
});
