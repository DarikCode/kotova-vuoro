import { describe, expect, it } from "vitest";
import {
  describeError,
  describeLog,
  describeViolation,
  DICTIONARIES,
  formatDate,
  formatDuration,
  interpolate,
  translator,
} from "@/i18n";
import { assignVisit, rankCandidates, reportSick, shiftVisit, getVisit, type Violation } from "@/lib/logic";
import { createDemoData } from "@/lib/seed";
import { parseTime } from "@/lib/time";

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("dictionaries", () => {
  const fiKeys = Object.keys(DICTIONARIES.fi).sort();
  const enKeys = Object.keys(DICTIONARIES.en).sort();

  it("have exactly the same keys in Finnish and English", () => {
    expect(enKeys).toEqual(fiKeys);
  });

  it.each(fiKeys)("%s: no empty text, same placeholders in both languages", (key) => {
    const fi = DICTIONARIES.fi[key as keyof typeof DICTIONARIES.fi];
    const en = DICTIONARIES.en[key as keyof typeof DICTIONARIES.en];
    expect(fi.trim()).not.toBe("");
    expect(en.trim()).not.toBe("");
    expect(placeholders(en)).toEqual(placeholders(fi));
  });
});

describe("helpers", () => {
  it("interpolates and leaves unknown placeholders visible", () => {
    expect(interpolate("{a} ja {b}", { a: 1 })).toBe("1 ja {b}");
  });

  it("translates in both languages", () => {
    expect(translator("fi")("status.uncovered")).toBe("Kattamatta");
    expect(translator("en")("status.uncovered")).toBe("Uncovered");
    expect(translator("en")("page.comingInStep", { step: 5 })).toBe("Built in step 5.");
  });

  it.each([
    [45, "45 min"],
    [60, "1 h"],
    [90, "1 h 30 min"],
    [659, "10 h 59 min"],
    [-30, "30 min"],
  ])("formatDuration(%i) = %s", (min, text) => {
    expect(formatDuration(min)).toBe(text);
  });

  it("formats the demo date", () => {
    expect(formatDate("2026-12-01", "fi")).toBe("1.12.2026");
    expect(formatDate("2026-12-01", "en")).toBe("1 Dec 2026");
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
    const fi = all.map((v) => describeViolation(translator("fi"), d, v));
    expect(fi).toEqual([
      "Sairaana tänään",
      "Puuttuu taito: muuttosiivous, lemmikit",
      "Päällekkäin klo 10:30 käynnin kanssa (12 min matka)",
      "Viikkotunnit ylittyvät 30 min",
      "Lepoaikaa vain 9 h 45 min (vaaditaan 11 h)",
    ]);
    for (const v of all) expect(describeViolation(translator("en"), d, v)).not.toMatch(/\{\w+\}/);
  });

  it("explains real ranking results without leftover placeholders", () => {
    const t = translator("fi");
    const r = rankCandidates(d, getVisit(d, "v-01"));
    for (const c of [...r.overridable, ...r.excluded]) {
      for (const v of c.violations) expect(describeViolation(t, d, v)).not.toMatch(/\{\w+\}/);
    }
  });

  it("describes action errors", () => {
    const blocked = assignVisit(d, "v-02", "c-mikko");
    if (blocked.ok) throw new Error("expected error");
    expect(describeError(translator("fi"), d, blocked.error)).toMatch(/^Siivooja ei voi ottaa käyntiä: Puuttuu taito: muuttosiivous/);
    expect(describeError(translator("en"), d, { code: "IN_THE_PAST" })).toBe("That time has already passed.");
  });

  it("describes activity-log entries", () => {
    const a = assignVisit(d, "v-01", "c-mikko");
    if (!a.ok) throw new Error("setup");
    const s = shiftVisit(a.data, "v-02", parseTime("12:30"));
    if (!s.ok) throw new Error("setup");
    const t = translator("fi");
    expect(s.data.log.map((e) => describeLog(t, s.data, e))).toEqual([
      "12:30 Muuttosiivous Rantanen siirrettiin 10:30 → 12:30",
      "07:45 Perhe Aaltonen → Mikko Salonen",
      "Aino Lehtinen ilmoitettiin sairaaksi",
    ]);
  });
});
