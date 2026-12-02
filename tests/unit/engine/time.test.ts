import { describe, expect, it } from "vitest";
import { buildTravelMatrix } from "@/engine/seed";
import { conflictsWithTravel, formatTime, parseTime, visitEnd } from "@/engine/time";

describe("time helpers", () => {
  it("formats and parses times", () => {
    expect(formatTime(465)).toBe("07:45");
    expect(formatTime(-120)).toBe("22:00");
    expect(parseTime("07:45")).toBe(465);
    expect(() => parseTime("7.45")).toThrow();
  });

  it("computes visit end", () => {
    expect(visitEnd({ startMin: 465, durationMin: 120 })).toBe(585);
  });
});

describe("conflictsWithTravel", () => {
  const travel = buildTravelMatrix();
  const at = (start: string, durationMin: number, district: "kallio" | "pasila") => ({
    startMin: parseTime(start),
    durationMin,
    district,
  });

  it("detects a direct overlap", () => {
    expect(conflictsWithTravel(travel, at("08:00", 120, "kallio"), at("09:00", 60, "kallio"))).toBe(true);
  });
  it("detects a gap shorter than the travel time (Kallio -> Pasila is 12 min)", () => {
    expect(conflictsWithTravel(travel, at("08:00", 120, "kallio"), at("10:10", 60, "pasila"))).toBe(true);
  });
  it("allows back-to-back visits with exactly enough travel time", () => {
    expect(conflictsWithTravel(travel, at("08:00", 120, "kallio"), at("10:12", 60, "pasila"))).toBe(false);
  });
  it("is order independent", () => {
    expect(conflictsWithTravel(travel, at("10:10", 60, "pasila"), at("08:00", 120, "kallio"))).toBe(true);
  });
});
