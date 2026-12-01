import { describe, expect, it } from "vitest";
import { buildBoard, timelinePosition, TIMELINE_END_MIN, TIMELINE_START_MIN, visitView } from "@/engine/board";
import { assignVisit, moveToAnotherDay, reportSick } from "@/engine/logic";
import { createDemoData } from "@/engine/seed";
import { parseTime } from "@/engine/time";
import type { ActionResult } from "@/engine/logic";
import type { DemoData } from "@/engine/types";

const ok = (r: ActionResult): DemoData => {
  if (!r.ok) throw new Error(r.error.code);
  return r.data;
};

describe("timelinePosition", () => {
  it("places the start of the day at 0% and the end at 100%", () => {
    expect(timelinePosition(TIMELINE_START_MIN, TIMELINE_END_MIN - TIMELINE_START_MIN)).toEqual({ leftPct: 0, widthPct: 100 });
  });

  it("places a visit proportionally (07:00–20:00 = 13 h)", () => {
    // 13:30 is 6.5 h after 07:00 -> 50%; 78 min of 780 = 10%
    expect(timelinePosition(parseTime("13:30"), 78)).toEqual({ leftPct: 50, widthPct: 10 });
  });

  it("clips visits that run past the edges", () => {
    expect(timelinePosition(parseTime("06:00"), 120)).toEqual({ leftPct: 0, widthPct: 7.69 });
    expect(timelinePosition(parseTime("19:30"), 120).widthPct).toBeCloseTo(3.85, 2);
  });
});

describe("buildBoard", () => {
  it("shows every cleaner with their own visits in time order", () => {
    const board = buildBoard(createDemoData());
    expect(board.rows).toHaveLength(8);
    const aino = board.rows.find((r) => r.cleaner.id === "c-aino")!;
    expect(aino.visits.map((v) => v.visit.id)).toEqual(["v-01", "v-02", "v-03", "v-04"]);
    expect(aino.visits[0]).toMatchObject({ timeRange: "07:45–09:45", districtName: "Kallio" });
    expect(aino.minutesToday).toBe(120 + 180 + 210 + 90);
    expect(board.uncovered).toEqual([]);
    expect(board.counts.planned).toBe(16);
  });

  it("has an axis tick for every full hour 07–20", () => {
    expect(buildBoard(createDemoData()).hours.map((m) => m / 60)).toEqual([7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
  });

  it("after a sick report: the row stays in place, empty, with its visits shown as gaps and in the uncovered lane", () => {
    const before = buildBoard(createDemoData());
    const board = buildBoard(ok(reportSick(createDemoData(), "c-aino")));
    expect(board.rows.map((r) => r.cleaner.id)).toEqual(before.rows.map((r) => r.cleaner.id));
    const aino = board.rows.find((r) => r.cleaner.id === "c-aino")!;
    expect(aino).toMatchObject({ sick: true, visits: [] });
    expect(aino.gaps.map((v) => v.visit.id)).toEqual(["v-01", "v-02", "v-03", "v-04"]);
    expect(board.rows.filter((r) => r.cleaner.id !== "c-aino").every((r) => r.gaps.length === 0)).toBe(true);
    expect(board.uncovered.map((v) => v.visit.id)).toEqual(["v-01", "v-02", "v-03", "v-04"]);
    expect(board.uncovered[0]!.originalCleanerName).toBe("Aino Lehtinen");
    expect(board.counts.uncovered).toBe(4);
  });

  it("an assigned visit moves to its new cleaner's row and updates the week balance", () => {
    const before = buildBoard(ok(reportSick(createDemoData(), "c-aino")));
    const after = buildBoard(ok(assignVisit(ok(reportSick(createDemoData(), "c-aino")), "v-01", "c-mikko")));
    const mikkoBefore = before.rows.find((r) => r.cleaner.id === "c-mikko")!;
    const mikkoAfter = after.rows.find((r) => r.cleaner.id === "c-mikko")!;
    expect(mikkoAfter.visits.map((v) => v.visit.id)).toEqual(["v-01", "v-05", "v-06"]);
    expect(mikkoAfter.weekLeftMin).toBe(mikkoBefore.weekLeftMin - 120);
    expect(after.rows.find((r) => r.cleaner.id === "c-aino")!.gaps.map((v) => v.visit.id)).toEqual(["v-02", "v-03", "v-04"]);
    expect(after.uncovered.map((v) => v.visit.id)).toEqual(["v-02", "v-03", "v-04"]);
    expect(after.counts).toMatchObject({ covered: 1, uncovered: 3 });
  });

  it("lists visits moved to another day separately", () => {
    const d = ok(moveToAnotherDay(ok(reportSick(createDemoData(), "c-aino")), "v-02"));
    const board = buildBoard(d);
    expect(board.moved.map((v) => v.visit.id)).toEqual(["v-02"]);
    expect(board.uncovered.map((v) => v.visit.id)).not.toContain("v-02");
  });
});

describe("visitView edge cases", () => {
  it("fails loudly on a visit whose customer does not exist", () => {
    const d = createDemoData();
    expect(() => visitView(d, { ...d.visits[0]!, customerId: "k-missing" })).toThrow("unknown customer k-missing");
  });

  it("falls back to the district id when the district has no name", () => {
    const d = createDemoData();
    d.districts = [];
    expect(visitView(d, d.visits[0]!).districtName).toBe("kallio");
  });
});
