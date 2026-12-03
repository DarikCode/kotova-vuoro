import { describe, expect, it } from "vitest";
import {
  MAX_REPORT_DAYS,
  monthOf,
  needsFixing,
  previousMonth,
  stateLabel,
  summarize,
  summaryCsv,
  toCsv,
  totals,
  visitsCsv,
  visitState,
  workedMinutes,
  type HoursVisit,
} from "@/lib/hours";

const TZ = "Europe/Helsinki";
// Helsinki is UTC+2 in December.
const at = (iso: string) => new Date(`${iso}+02:00`);
const NOW = at("2026-12-03T12:00:00");
const names: Record<string, string> = { a: "Aino", b: "Bertta" };
const nameOf = (id: string) => names[id] ?? "?";

function visit(over: Partial<HoursVisit> & { id: string }): HoursVisit {
  return {
    onDate: "2026-12-02",
    startsAt: at("2026-12-02T09:00:00"),
    endsAt: at("2026-12-02T11:00:00"),
    durationMin: 120,
    cleanerId: "a",
    status: "planned",
    checkedInAt: null,
    checkedOutAt: null,
    customerName: "Perhe Virtanen",
    address: "Kotikatu 1",
    timesFixedReason: null,
    ...over,
  };
}

const done = visit({ id: "1", checkedInAt: at("2026-12-02T09:05:00"), checkedOutAt: at("2026-12-02T11:20:00") });
const open = visit({ id: "2", checkedInAt: at("2026-12-02T13:00:00"), startsAt: at("2026-12-02T13:00:00"), endsAt: at("2026-12-02T14:00:00"), durationMin: 60 });
const missed = visit({ id: "3", cleanerId: "b" });
const active = visit({ id: "4", onDate: "2026-12-03", startsAt: at("2026-12-03T11:00:00"), endsAt: at("2026-12-03T13:00:00") });
const upcoming = visit({ id: "5", onDate: "2026-12-04", startsAt: at("2026-12-04T09:00:00"), endsAt: at("2026-12-04T11:00:00") });
const cancelled = visit({ id: "6", status: "cancelled" });
const nobody = visit({ id: "7", cleanerId: null });

describe("visit states", () => {
  it("tells done, open, missed, active and upcoming apart", () => {
    expect([done, open, missed, active, upcoming].map((v) => visitState(v, NOW))).toEqual(["done", "open", "missed", "active", "upcoming"]);
    expect(visitState({ ...active, checkedInAt: at("2026-12-03T11:02:00") }, NOW)).toBe("active");
  });
  it("counts worked minutes only with both times", () => {
    expect(workedMinutes(done)).toBe(135);
    expect(workedMinutes(open)).toBeNull();
  });
  it("flags what payroll can't use yet", () => {
    expect(["done", "open", "missed", "active", "upcoming"].filter((s) => needsFixing(s as never))).toEqual(["open", "missed"]);
  });
});

describe("summarize", () => {
  const rows = summarize([upcoming, missed, done, open, active, cancelled, nobody], NOW, nameOf);
  it("adds up each cleaner, leaving out cancelled and unassigned visits", () => {
    expect(rows.map((r) => r.cleanerId)).toEqual(["a", "b"]);
    expect(rows[0]).toEqual({ cleanerId: "a", visits: 4, done: 1, plannedMin: 420, workedMin: 135, donePlannedMin: 120, toFix: 1 });
    expect(rows[1]).toMatchObject({ visits: 1, done: 0, workedMin: 0, toFix: 1 });
  });
  it("and in total", () => {
    expect(totals(rows)).toEqual({ visits: 5, done: 1, plannedMin: 540, workedMin: 135, toFix: 2 });
  });
});

describe("CSV", () => {
  it("quotes only what needs it and starts with a byte order mark", () => {
    expect(toCsv([["a", 1, null], ['say "hi"; bye', " x", "y\nz"]])).toBe('﻿a;1;\r\n"say ""hi""; bye";" x";"y\nz"\r\n');
  });
  it("writes the per-cleaner summary with decimal commas in Finnish", () => {
    const rows = summarize([done, open, missed], NOW, nameOf);
    expect(summaryCsv(rows, nameOf, "fi").split("\r\n")).toEqual([
      "﻿Siivooja;Käyntejä;Tehty;Suunnitellut tunnit;Tehdyt tunnit;Korjattavaa",
      "Aino;2;1;3;2,25;1",
      "Bertta;1;0;2;0;1",
      "",
    ]);
    expect(summaryCsv(rows, nameOf, "en")).toContain("Aino;2;1;3;2.25;1");
  });
  it("writes one row per visit in time order, with the clock in the company's zone", () => {
    const lines = visitsCsv([open, done, cancelled, { ...missed, timesFixedReason: "Kysytty puhelimessa" }], NOW, nameOf, TZ, "fi").split("\r\n");
    expect(lines[0]).toBe("﻿Päivä;Siivooja;Asiakas;Osoite;Suunniteltu alku;Suunniteltu loppu;Suunnitellut tunnit;Aloitti;Lopetti;Tehdyt tunnit;Tila;Korjauksen syy");
    expect(lines.slice(1, 4)).toEqual([
      "2026-12-02;Aino;Perhe Virtanen;Kotikatu 1;09:00;11:00;2;09:05;11:20;2,25;Tehty;",
      "2026-12-02;Bertta;Perhe Virtanen;Kotikatu 1;09:00;11:00;2;;;;Aloitus puuttuu;Kysytty puhelimessa",
      "2026-12-02;Aino;Perhe Virtanen;Kotikatu 1;13:00;14:00;1;13:00;;;Lopetus puuttuu;",
    ]);
    expect(lines).toHaveLength(5);
  });
  it("shows the date of a check-out after midnight", () => {
    const late = { ...done, checkedOutAt: at("2026-12-03T00:30:00") };
    expect(visitsCsv([late], NOW, nameOf, TZ, "en")).toContain(";09:05;2026-12-03 00:30;15.42;Done;");
  });
  it("labels states in both languages", () => {
    expect(stateLabel("open", "en")).toBe("Check-out missing");
  });
});

describe("periods", () => {
  it("knows month ends, leap years included", () => {
    expect(monthOf("2026-12-03")).toEqual({ from: "2026-12-01", to: "2026-12-31" });
    expect(monthOf("2028-02-10")).toEqual({ from: "2028-02-01", to: "2028-02-29" });
    expect(previousMonth("2026-12-03")).toEqual({ from: "2026-11-01", to: "2026-11-30" });
    expect(previousMonth("2027-01-15")).toEqual({ from: "2026-12-01", to: "2026-12-31" });
    expect(MAX_REPORT_DAYS).toBe(366);
  });
});
