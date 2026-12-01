import { describe, expect, it } from "vitest";
import { buildBoard } from "@/engine/board";
import { buildCleanerDay } from "@/engine/cleanerDay";
import { applyCommand } from "@/engine/commands";
import { assignVisit, checkIn, checkInState, checkOut, reportSick, summary, type ActionResult } from "@/engine/logic";
import { createDemoData } from "@/engine/seed";
import type { DemoData } from "@/engine/types";

function ok(result: ActionResult): DemoData {
  if (!result.ok) throw new Error(`expected ok, got ${JSON.stringify(result.error)}`);
  return result.data;
}
function err(result: ActionResult) {
  if (result.ok) throw new Error("expected an error");
  return result.error;
}

describe("checkIn / checkOut", () => {
  it("starts and finishes a visit, with log entries", () => {
    const d0 = createDemoData();
    const d1 = ok(checkIn(d0, "v-01", "c-aino"));
    expect(checkInState(d1, "v-01")).toBe("in");
    expect(d1.log[0]).toMatchObject({ type: "check_in", visitId: "v-01", cleanerId: "c-aino" });
    const d2 = ok(checkOut(d1, "v-01", "c-aino"));
    expect(checkInState(d2, "v-01")).toBe("out");
    expect(d2.log.map((l) => l.type)).toEqual(["check_out", "check_in"]);
    // inputs untouched (undo relies on this)
    expect(d0.checkIns).toEqual([]);
    expect(checkInState(d1, "v-01")).toBe("in");
  });

  it("someone else's visit looks like a missing one", () => {
    expect(err(checkIn(createDemoData(), "v-05", "c-aino"))).toEqual({ code: "NOT_FOUND", id: "v-05" });
    expect(err(checkIn(createDemoData(), "v-99", "c-aino"))).toEqual({ code: "NOT_FOUND", id: "v-99" });
  });

  it("a sick cleaner can't check in", () => {
    // Mikko is sick but (by construction here) still holds a visit.
    const d = createDemoData();
    d.absences.push({ cleanerId: "c-mikko", atMin: d.nowMin });
    expect(err(checkIn(d, "v-05", "c-mikko"))).toEqual({ code: "ABSENT_TODAY" });
  });

  it("only planned, covered or flagged visits can be started", () => {
    const d = createDemoData();
    d.visits.find((v) => v.id === "v-05")!.status = "moved";
    expect(err(checkIn(d, "v-05", "c-mikko"))).toEqual({ code: "NOT_ASSIGNABLE", status: "moved" });
  });

  it("one visit at a time, and never the same visit twice", () => {
    const d1 = ok(checkIn(createDemoData(), "v-01", "c-aino"));
    expect(err(checkIn(d1, "v-02", "c-aino"))).toEqual({ code: "OTHER_VISIT_OPEN" });
    expect(err(checkIn(d1, "v-01", "c-aino"))).toEqual({ code: "ALREADY_CHECKED_IN" });
    const d2 = ok(checkOut(d1, "v-01", "c-aino"));
    expect(err(checkIn(d2, "v-01", "c-aino"))).toEqual({ code: "ALREADY_CHECKED_IN" });
    expect(checkInState(ok(checkIn(d2, "v-02", "c-aino")), "v-02")).toBe("in");
  });

  it("check-out needs an open check-in of her own", () => {
    const d0 = createDemoData();
    expect(err(checkOut(d0, "v-01", "c-aino"))).toEqual({ code: "NOT_CHECKED_IN" });
    const d1 = ok(checkIn(d0, "v-01", "c-aino"));
    expect(err(checkOut(d1, "v-01", "c-mikko"))).toEqual({ code: "NOT_CHECKED_IN" });
    const d2 = ok(checkOut(d1, "v-01", "c-aino"));
    expect(err(checkOut(d2, "v-01", "c-aino"))).toEqual({ code: "NOT_CHECKED_IN" });
  });

  it("is reachable through commands (same path as the UI)", () => {
    const d = ok(applyCommand(createDemoData(), { type: "checkIn", visitId: "v-01", cleanerId: "c-aino" }));
    expect(checkInState(ok(applyCommand(d, { type: "checkOut", visitId: "v-01", cleanerId: "c-aino" })), "v-01")).toBe("out");
  });
});

describe("reportSick with check-ins", () => {
  it("a visit in progress stays with her and is flagged; the rest go uncovered", () => {
    const d = ok(reportSick(ok(checkIn(createDemoData(), "v-01", "c-aino")), "c-aino"));
    expect(d.visits.find((v) => v.id === "v-01")).toMatchObject({ cleanerId: "c-aino", status: "warning", note: "started" });
    expect(summary(d).uncovered).toBe(3);
    expect(d.log.map((l) => l.type)).toEqual(["started_flagged", "sick", "check_in"]);
  });

  it("a finished visit is left alone", () => {
    let d = ok(checkIn(createDemoData(), "v-01", "c-aino"));
    d = ok(reportSick(ok(checkOut(d, "v-01", "c-aino")), "c-aino"));
    expect(d.visits.find((v) => v.id === "v-01")).toMatchObject({ cleanerId: "c-aino", status: "planned" });
    expect(summary(d).uncovered).toBe(3);
    expect(d.log.some((l) => l.type === "started_flagged")).toBe(false);
  });

  it("a visit checked in after its planned end (late) is still treated as in progress", () => {
    const d0 = ok(checkIn(createDemoData(), "v-01", "c-aino"));
    d0.nowMin = 600; // 10:00, after v-01 (07:45–09:45) should have ended
    const d = ok(reportSick(d0, "c-aino"));
    expect(d.visits.find((v) => v.id === "v-01")?.status).toBe("warning");
  });
});

describe("buildCleanerDay", () => {
  it("lists her own visits in time order, next one startable", () => {
    const day = buildCleanerDay(createDemoData(), "c-aino")!;
    expect(day.visits.map((v) => v.visit.id)).toEqual(["v-01", "v-02", "v-03", "v-04"]);
    expect(day.visits.map((v) => v.canCheckIn)).toEqual([true, false, false, false]);
    expect(day.remaining).toBe(4);
    expect(day.absence).toBeNull();
    // Customer phone numbers are never part of the view.
    expect(JSON.stringify(day.visits.map((v) => [v.timeRange, v.districtName]))).not.toMatch(/\+358/);
  });

  it("while a visit is open, only check-out is offered; after it, the next visit", () => {
    const d1 = ok(checkIn(createDemoData(), "v-01", "c-aino"));
    const open = buildCleanerDay(d1, "c-aino")!;
    expect(open.visits.map((v) => [v.canCheckIn, v.canCheckOut])).toEqual([
      [false, true],
      [false, false],
      [false, false],
      [false, false],
    ]);
    const done = buildCleanerDay(ok(checkOut(d1, "v-01", "c-aino")), "c-aino")!;
    expect(done.visits.map((v) => v.canCheckIn)).toEqual([false, true, false, false]);
    expect(done.visits[0]!.checkIn).toBe("out");
    expect(done.remaining).toBe(3);
  });

  it("after a sick report: the absence, and only the flagged visit in progress", () => {
    const d = ok(reportSick(ok(checkIn(createDemoData(), "v-01", "c-aino")), "c-aino", "kuume"));
    const day = buildCleanerDay(d, "c-aino")!;
    expect(day.absence).toMatchObject({ cleanerId: "c-aino", reason: "kuume" });
    expect(day.visits).toHaveLength(1);
    expect(day.visits[0]).toMatchObject({ flagged: true, canCheckIn: false, canCheckOut: true });
  });

  it("marks a visit she took over from someone else as new", () => {
    const sick = ok(reportSick(createDemoData(), "c-aino"));
    const d = ok(assignVisit(sick, "v-01", "c-mikko", { lang: "fi" }));
    const day = buildCleanerDay(d, "c-mikko")!;
    expect(day.visits.map((v) => [v.visit.id, v.isNew])).toEqual([
      ["v-01", true],
      ["v-05", false],
      ["v-06", false],
    ]);
  });

  it("returns null for a cleaner this login can't see", () => {
    expect(buildCleanerDay(createDemoData(), "c-nobody")).toBeNull();
  });
});

describe("dispatcher board shows check-ins", () => {
  it("in progress and done", () => {
    let d = ok(checkIn(createDemoData(), "v-01", "c-aino"));
    d = ok(checkIn(d, "v-07", "c-leena"));
    d = ok(checkOut(d, "v-07", "c-leena"));
    const views = buildBoard(d).rows.flatMap((r) => r.visits);
    const state = (id: string) => views.find((v) => v.visit.id === id)?.checkIn;
    expect([state("v-01"), state("v-07"), state("v-05")]).toEqual(["in", "out", "none"]);
  });
});
