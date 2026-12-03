import { describe, expect, it } from "vitest";
import {
  addDays,
  dayBounds,
  formatClock,
  formatDateTime,
  formatDayLong,
  isoWeek,
  isValidTimeZone,
  localDate,
  offsetMinutes,
  zonedTime,
} from "@/lib/datetime";
import { errorCode } from "@/lib/errors";
import { initials, looksLikeEmail, MIN_PASSWORD_LENGTH, normalizeEmail, passwordProblem } from "@/lib/people";
import {
  assignableRoles,
  canEditCompany,
  canManageMember,
  canManagePeople,
  canPlan,
  canReadActivity,
  homePath,
  isOfficeUser,
  isRole,
  ROLES,
  sortRoles,
} from "@/lib/roles";

const HKI = "Europe/Helsinki";

describe("roles", () => {
  it("recognises and orders roles", () => {
    expect(isRole("cleaner")).toBe(true);
    expect(isRole("boss")).toBe(false);
    expect(isRole(3)).toBe(false);
    expect(sortRoles(["cleaner", "owner", "cleaner", "dispatcher"])).toEqual(["owner", "dispatcher", "cleaner"]);
  });

  it("decides who uses the office app and where they land", () => {
    expect(isOfficeUser(["cleaner"])).toBe(false);
    expect(isOfficeUser(["cleaner", "supervisor"])).toBe(true);
    expect(homePath(["cleaner"])).toBe("/my");
    expect(homePath(["dispatcher"])).toBe("/today");
  });

  it("lets only owners and admins manage people and the company", () => {
    expect(canManagePeople(["admin"])).toBe(true);
    expect(canManagePeople(["dispatcher", "supervisor"])).toBe(false);
    expect(canEditCompany(["owner"])).toBe(true);
    expect(canEditCompany(["cleaner"])).toBe(false);
    expect(canReadActivity(["supervisor"])).toBe(true);
    expect(canReadActivity(["dispatcher"])).toBe(false);
    expect(canPlan(["dispatcher"])).toBe(true);
    expect(canPlan(["supervisor", "cleaner"])).toBe(false);
  });

  it("only owners hand out the owner role, and admins can't touch owners", () => {
    expect(assignableRoles(["owner"])).toEqual([...ROLES]);
    expect(assignableRoles(["admin"])).not.toContain("owner");
    expect(assignableRoles(["dispatcher"])).toEqual([]);
    expect(canManageMember(["admin"], ["owner"])).toBe(false);
    expect(canManageMember(["admin"], ["cleaner"])).toBe(true);
    expect(canManageMember(["owner"], ["owner", "admin"])).toBe(true);
    expect(canManageMember(["cleaner"], ["cleaner"])).toBe(false);
  });
});

describe("people", () => {
  it.each([
    ["Aino Lehtinen", "AL"],
    ["  maria  de la  cruz ", "MC"],
    ["madonna", "M"],
    ["", "?"],
    ["Äijä Öhman", "ÄÖ"],
  ])("initials(%j) = %s", (name, out) => {
    expect(initials(name)).toBe(out);
  });

  it("checks and normalises email addresses", () => {
    expect(looksLikeEmail(" aino@kotova.example ")).toBe(true);
    expect(looksLikeEmail("aino@kotova")).toBe(false);
    expect(looksLikeEmail("aino kotova.example")).toBe(false);
    expect(normalizeEmail("  Aino@Kotova.Example ")).toBe("aino@kotova.example");
  });
});

describe("errors", () => {
  it.each([
    [{ message: "already_invited" }, "already_invited"],
    [{ message: "last_owner", code: "P0001" }, "last_owner"],
    [{ status: 403, message: "This email address has not been invited to Vuorokone." }, "not_invited"],
    [{ status: 429, message: "Too many" }, "rate_limited"],
    [{ code: "over_email_send_rate_limit", message: "x" }, "rate_limited"],
    [{ message: "email rate limit exceeded" }, "rate_limited"],
    [new TypeError("Failed to fetch"), "network"],
    [{ code: "23505", message: "duplicate key value violates unique constraint" }, "duplicate"],
    [{ code: "23514", message: "violates check constraint" }, "invalid_input"],
    [{ status: 400, code: "invalid_credentials", message: "Invalid login credentials" }, "invalid_credentials"],
    [{ status: 400, message: "Invalid login credentials" }, "invalid_credentials"],
    [{ status: 422, code: "weak_password", message: "Password should be at least 8 characters." }, "weak_password"],
    [{ status: 422, code: "same_password", message: "New password should be different from the old password." }, "same_password"],
    [{ message: "duplicate key value violates unique constraint" }, "unknown"],
    [null, "unknown"],
    ["oops", "unknown"],
  ])("errorCode(%j) = %s", (error, code) => {
    expect(errorCode(error)).toBe(code);
  });
});

describe("dates in the company's time zone", () => {
  it("knows valid time zones", () => {
    expect(isValidTimeZone(HKI)).toBe(true);
    expect(isValidTimeZone("Mars/Olympus")).toBe(false);
  });

  it("follows Helsinki's summer and winter offsets", () => {
    expect(offsetMinutes(new Date("2026-12-01T05:00:00Z"), HKI)).toBe(120);
    expect(offsetMinutes(new Date("2026-07-01T05:00:00Z"), HKI)).toBe(180);
  });

  it("finds the calendar day an instant falls on", () => {
    // 23:30 UTC on 30 Nov is already 1 Dec in Helsinki.
    expect(localDate(new Date("2026-11-30T23:30:00Z"), HKI)).toBe("2026-12-01");
    expect(localDate(new Date("2026-11-30T21:30:00Z"), HKI)).toBe("2026-11-30");
  });

  it("turns a wall-clock time into the right instant", () => {
    expect(zonedTime("2026-12-01", 7 * 60 + 45, HKI).toISOString()).toBe("2026-12-01T05:45:00.000Z");
    expect(zonedTime("2026-07-01", 7 * 60 + 45, HKI).toISOString()).toBe("2026-07-01T04:45:00.000Z");
  });

  it("handles the days daylight saving changes", () => {
    // Clocks go forward on 29 March 2026 (03:00 -> 04:00): a 23-hour day.
    const spring = dayBounds("2026-03-29", HKI);
    expect((spring.end.getTime() - spring.start.getTime()) / 3600000).toBe(23);
    expect(zonedTime("2026-03-29", 8 * 60, HKI).toISOString()).toBe("2026-03-29T05:00:00.000Z");
    // Clocks go back on 25 October 2026 (04:00 -> 03:00): a 25-hour day.
    const autumn = dayBounds("2026-10-25", HKI);
    expect((autumn.end.getTime() - autumn.start.getTime()) / 3600000).toBe(25);
    expect(zonedTime("2026-10-25", 8 * 60, HKI).toISOString()).toBe("2026-10-25T06:00:00.000Z");
  });

  it("adds days across months and years", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });

  it.each([
    ["2026-12-01", 49],
    ["2026-01-01", 1],
    ["2027-01-01", 53],
    ["2026-12-28", 53],
  ])("isoWeek(%s) = %i", (date, week) => {
    expect(isoWeek(date)).toBe(week);
  });

  it("formats days and times in Finnish and English", () => {
    expect(formatDayLong("2026-12-01", "fi")).toBe("tiistai 1. joulukuuta");
    expect(formatDayLong("2026-12-01", "en")).toBe("Tuesday 1 December");
    const t = new Date("2026-12-01T05:45:00Z");
    expect(formatClock(t, HKI)).toBe("07:45");
    expect(formatDateTime(t, HKI, "fi")).toBe("1.12.2026 klo 07:45");
    expect(formatDateTime(t, HKI, "en")).toBe("1 Dec 2026, 07:45");
  });
});

describe("passwordProblem", () => {
  it("asks for at least eight characters", () => {
    expect(MIN_PASSWORD_LENGTH).toBe(8);
    expect(passwordProblem("", "")).toBe("short");
    expect(passwordProblem("1234567", "1234567")).toBe("short");
  });
  it("asks for the same password twice", () => {
    expect(passwordProblem("siivous-2027", "siivous-2028")).toBe("mismatch");
  });
  it("accepts a long enough password typed twice", () => {
    expect(passwordProblem("12345678", "12345678")).toBeNull();
    expect(passwordProblem("pitkä salasana ääkkösillä", "pitkä salasana ääkkösillä")).toBeNull();
  });
});
