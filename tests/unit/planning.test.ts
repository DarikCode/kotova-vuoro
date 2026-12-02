import { describe, expect, it } from "vitest";
import { checkWindow, DURATION_CHOICES, formatClock, formatHours, parseClock, parseHours } from "@/lib/planning";

describe("clock times", () => {
  it.each([
    ["07:30", 450],
    ["7:30", 450],
    ["7.30", 450],
    ["0730", 450],
    ["7", 420],
    [" 18:00 ", 1080],
    ["24:00", 1440],
    ["00:00", 0],
  ])("parseClock(%j) = %i", (text, min) => {
    expect(parseClock(text)).toBe(min);
  });

  it.each(["", "25:00", "24:30", "7:75", "seven", "7:3"])("parseClock(%j) is null", (text) => {
    expect(parseClock(text)).toBeNull();
  });

  it("formats minutes as a clock", () => {
    expect(formatClock(450)).toBe("07:30");
    expect(formatClock(1440)).toBe("24:00");
  });
});

describe("hours", () => {
  it("parses Finnish and English decimals", () => {
    expect(parseHours("37,5")).toBe(2250);
    expect(parseHours("37.5")).toBe(2250);
    expect(parseHours("40")).toBe(2400);
    expect(parseHours("  ")).toBeNull();
    expect(parseHours("lots")).toBeNaN();
    expect(parseHours("-3")).toBeNaN();
  });

  it("formats in the reader's language", () => {
    expect(formatHours(2250, "fi")).toBe("37,5");
    expect(formatHours(2250, "en")).toBe("37.5");
    expect(formatHours(2400, "fi")).toBe("40");
  });

  it("offers durations from 15 minutes to 8 hours", () => {
    expect(DURATION_CHOICES[0]).toBe(15);
    expect(DURATION_CHOICES.at(-1)).toBe(480);
  });
});

describe("start windows", () => {
  it("is optional", () => {
    expect(checkWindow("", "")).toEqual({ start: null, end: null, error: null });
  });

  it("needs both ends, in order", () => {
    expect(checkWindow("07:00", "10:00")).toEqual({ start: 420, end: 600, error: null });
    expect(checkWindow("07:00", "").error).toBe("end");
    expect(checkWindow("", "10:00").error).toBe("start");
    expect(checkWindow("10:00", "07:00").error).toBe("order");
    expect(checkWindow("24:00", "24:00").error).toBe("start");
    expect(checkWindow("07:00", "00:00").error).toBe("end");
  });
});
