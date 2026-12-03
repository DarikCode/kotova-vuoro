import { describe, expect, it } from "vitest";
import { daysBetween, MAX_PLAN_WEEKS, mondayOf, nextOccurrences, occurrences, occursOn, scheduleProblems, weekdayOf, weeksToCover, type Schedule } from "@/lib/recurrence";

const weekly = (weekdays: (1 | 2 | 3 | 4 | 5 | 6 | 7)[], intervalWeeks = 1, startsOn = "2026-12-01", endsOn: string | null = null): Schedule => ({
  recurrence: { kind: "weekly", intervalWeeks, weekdays },
  startsOn,
  endsOn,
});

describe("calendar helpers", () => {
  it("knows ISO weekdays and Mondays", () => {
    expect(weekdayOf("2026-12-01")).toBe(2); // Tuesday
    expect(weekdayOf("2026-12-06")).toBe(7); // Sunday
    expect(mondayOf("2026-12-06")).toBe("2026-11-30");
    expect(mondayOf("2027-01-01")).toBe("2026-12-28");
    expect(daysBetween("2026-12-28", "2027-01-04")).toBe(7);
  });
});

describe("weekly patterns", () => {
  it("every Tuesday", () => {
    expect(occurrences(weekly([2]), "2026-12-01", "2026-12-31")).toEqual(["2026-12-01", "2026-12-08", "2026-12-15", "2026-12-22", "2026-12-29"]);
  });

  it("several weekdays", () => {
    expect(occurrences(weekly([1, 4]), "2026-12-01", "2026-12-10")).toEqual(["2026-12-03", "2026-12-07", "2026-12-10"]);
  });

  it("every other week, counted from the start date's week", () => {
    // Starts on Thursday 3 Dec: the Monday of that week is in the cycle.
    expect(occurrences(weekly([1], 2, "2026-12-03"), "2026-11-30", "2027-01-15")).toEqual(["2026-12-14", "2026-12-28", "2027-01-11"]);
  });

  it("every fourth week across the new year", () => {
    expect(occurrences(weekly([5], 4, "2026-12-04"), "2026-12-01", "2027-02-28")).toEqual(["2026-12-04", "2027-01-01", "2027-01-29", "2027-02-26"]);
  });

  it("respects start and end dates", () => {
    const s = weekly([2], 1, "2026-12-08", "2026-12-22");
    expect(occursOn(s, "2026-12-01")).toBe(false);
    expect(occurrences(s, "2026-12-01", "2026-12-31")).toEqual(["2026-12-08", "2026-12-15", "2026-12-22"]);
  });
});

describe("monthly patterns", () => {
  it("the first Monday of each month", () => {
    const s: Schedule = { recurrence: { kind: "monthly", nth: 1, weekday: 1 }, startsOn: "2026-12-01", endsOn: null };
    expect(occurrences(s, "2026-12-01", "2027-03-31")).toEqual(["2026-12-07", "2027-01-04", "2027-02-01", "2027-03-01"]);
  });

  it("the last Friday of each month", () => {
    const s: Schedule = { recurrence: { kind: "monthly", nth: -1, weekday: 5 }, startsOn: "2026-12-01", endsOn: null };
    expect(occurrences(s, "2026-12-01", "2027-03-31")).toEqual(["2026-12-25", "2027-01-29", "2027-02-26", "2027-03-26"]);
  });

  it("the fourth Wednesday", () => {
    const s: Schedule = { recurrence: { kind: "monthly", nth: 4, weekday: 3 }, startsOn: "2026-12-01", endsOn: null };
    expect(occurrences(s, "2026-12-01", "2027-01-31")).toEqual(["2026-12-23", "2027-01-27"]);
  });
});

describe("previews and checks", () => {
  it("lists the next dates from today or the start date, whichever is later", () => {
    expect(nextOccurrences(weekly([3], 1, "2027-01-01"), "2026-12-01", 3)).toEqual(["2027-01-06", "2027-01-13", "2027-01-20"]);
    expect(nextOccurrences(weekly([3]), "2026-12-10", 2)).toEqual(["2026-12-16", "2026-12-23"]);
  });

  it("stops at a limit", () => {
    expect(occurrences(weekly([1, 2, 3, 4, 5, 6, 7]), "2026-01-01", "2027-12-31", 10)).toHaveLength(10);
  });

  it("reports what a planner must fix", () => {
    expect(scheduleProblems(weekly([]))).toEqual(["noWeekdays"]);
    expect(scheduleProblems(weekly([1], 0))).toEqual(["badInterval"]);
    expect(scheduleProblems(weekly([1], 1, "2026-12-10", "2026-12-01"))).toEqual(["endBeforeStart"]);
    expect(scheduleProblems(weekly([1, 5], 2))).toEqual([]);
  });

  it("rejects text that is not a date", () => {
    expect(() => occursOn(weekly([1]), "1.12.2026")).toThrow();
  });
});

describe("date texts for the week plan", () => {
  it("formats short days, dates and weekday names in both languages", async () => {
    const { formatDate, formatDayShort, weekdayName } = await import("@/lib/datetime");
    expect(formatDayShort("2026-12-08", "fi")).toBe("ti 8.12.");
    expect(formatDayShort("2026-12-08", "en")).toBe("Tue 8 Dec");
    expect(formatDate("2027-01-04", "fi")).toBe("4.1.2027");
    expect(formatDate("2027-01-04", "en")).toBe("4 Jan 2027");
    expect(weekdayName(1, "fi", "long")).toBe("maanantai");
    expect(weekdayName(7, "fi", "short")).toBe("su");
    expect(weekdayName(3, "en", "short")).toBe("Wed");
  });

  it("splits a day into the weekday and number of a calendar tile", async () => {
    const { dayTile } = await import("@/lib/datetime");
    expect(dayTile("2026-12-04", "fi")).toEqual({ weekday: "pe", day: 4 });
    expect(dayTile("2027-01-31", "en")).toEqual({ weekday: "Sun", day: 31 });
  });
});

describe("weeksToCover", () => {
  // Thursday 3 December 2026; its week starts on Monday 30 November.
  const today = "2026-12-03";

  it("fills at least four weeks for this week, past weeks and the next few", () => {
    expect(weeksToCover(today, "2026-11-30")).toBe(4);
    expect(weeksToCover(today, "2026-11-02")).toBe(4);
    expect(weeksToCover(today, "2026-12-21")).toBe(4);
  });

  it("reaches the Sunday of a later week", () => {
    // Week of 28 Dec ends on Sunday 3 Jan: 32 days from today, so five weeks.
    expect(weeksToCover(today, "2026-12-28")).toBe(5);
    // Today + 5 * 7 - 1 days is Wednesday 6 Jan, past that Sunday.
    expect(daysBetween(today, "2027-01-03")).toBeLessThanOrEqual(5 * 7 - 1);
  });

  it("stops at the twelve-week limit", () => {
    expect(MAX_PLAN_WEEKS).toBe(12);
    expect(weeksToCover(today, "2027-02-15")).toBe(12);
    expect(weeksToCover(today, "2027-02-22")).toBeNull();
  });
});
