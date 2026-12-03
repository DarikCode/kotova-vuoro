import { describe, expect, it } from "vitest";
import { chartDays, labelIndexes, niceMax, smoothPath } from "@/lib/chart";
import type { HoursVisit } from "@/lib/hours";

// Helsinki is UTC+2 in December.
const at = (iso: string) => new Date(`${iso}+02:00`);
const NOW = at("2026-12-03T12:00:00");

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

describe("chartDays", () => {
  const visits = [
    visit({ id: "1", onDate: "2026-12-01", checkedInAt: at("2026-12-01T09:00:00"), checkedOutAt: at("2026-12-01T10:30:00") }),
    visit({ id: "2", checkedInAt: at("2026-12-02T09:00:00"), checkedOutAt: at("2026-12-02T11:00:00") }),
    visit({ id: "3" }), // missed: planned, not worked
    visit({ id: "4", status: "cancelled", checkedInAt: at("2026-12-02T09:00:00"), checkedOutAt: at("2026-12-02T11:00:00") }),
    visit({ id: "5", cleanerId: null }),
    visit({ id: "6", onDate: "2026-12-09" }), // outside the period
  ];

  it("gives every day of the period, with running totals", () => {
    const days = chartDays(visits, "2026-12-01", "2026-12-03", NOW);
    expect(days).toEqual([
      { date: "2026-12-01", workedMin: 90, plannedMin: 120, workedSoFar: 90, plannedSoFar: 120 },
      { date: "2026-12-02", workedMin: 120, plannedMin: 240, workedSoFar: 210, plannedSoFar: 360 },
      { date: "2026-12-03", workedMin: 0, plannedMin: 0, workedSoFar: 210, plannedSoFar: 360 },
    ]);
  });

  it("counts the same visits as the table: not cancelled, with a cleaner", () => {
    const [, day2] = chartDays(visits, "2026-12-01", "2026-12-02", NOW);
    expect(day2!.plannedMin).toBe(240);
  });

  it("is empty for a period that ends before it starts", () => {
    expect(chartDays(visits, "2026-12-03", "2026-12-01", NOW)).toEqual([]);
  });
});

describe("niceMax", () => {
  it.each([
    [0, 60],
    [30, 60],
    [61, 120],
    [4 * 60, 5 * 60],
    [21 * 60, 50 * 60],
    [81 * 60, 100 * 60],
    [100 * 60, 100 * 60],
    [101 * 60, 200 * 60],
  ])("%i minutes -> %i", (min, top) => expect(niceMax(min)).toBe(top));
});

describe("smoothPath", () => {
  it("is empty without points and a single move for one", () => {
    expect(smoothPath([])).toBe("");
    expect(smoothPath([[5, 10]])).toBe("M5,10");
  });

  it("is a straight line through points on a line", () => {
    expect(smoothPath([[0, 0], [10, 10], [20, 20]])).toBe("M0,0C3.33,3.33,6.67,6.67,10,10C13.33,13.33,16.67,16.67,20,20");
  });

  it("stays flat at a turning point, so the curve never overshoots", () => {
    // The middle point is a peak: both control points next to it share its y.
    const d = smoothPath([[0, 10], [10, 0], [20, 10]]);
    expect(d).toContain("6.67,0,10,0C13.33,0,");
  });

  it("keeps flat stretches flat", () => {
    const d = smoothPath([[0, 5], [10, 5], [20, 5]]);
    expect(d).toBe("M0,5C3.33,5,6.67,5,10,5C13.33,5,16.67,5,20,5");
  });
});

describe("labelIndexes", () => {
  it("labels every day when there are few", () => {
    expect(labelIndexes(4, 6)).toEqual([0, 1, 2, 3]);
  });
  it("spreads labels over a long period, first and last included", () => {
    expect(labelIndexes(31, 6)).toEqual([0, 6, 12, 18, 24, 30]);
  });
  it("has none for no days", () => {
    expect(labelIndexes(0, 6)).toEqual([]);
  });
});
