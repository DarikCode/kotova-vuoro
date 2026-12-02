import { describe, expect, it } from "vitest";
import { defaultPicks, minutesLeft, offerRound, offerStatus } from "@/lib/offers";

const now = new Date("2026-12-08T08:00:00Z");
const inMin = (m: number) => new Date(now.getTime() + m * 60_000);

describe("offers", () => {
  it("an open offer past its time has expired", () => {
    expect(offerStatus({ status: "open", expiresAt: inMin(5) }, now)).toBe("open");
    expect(offerStatus({ status: "open", expiresAt: inMin(0) }, now)).toBe("expired");
    expect(offerStatus({ status: "declined", expiresAt: inMin(-5) }, now)).toBe("declined");
  });

  it("counts whole minutes left, never below zero", () => {
    expect(minutesLeft(inMin(14.2), now)).toBe(15);
    expect(minutesLeft(inMin(-3), now)).toBe(0);
  });

  it("summarises a round of offers", () => {
    expect(offerRound([], now)).toBeNull();
    expect(
      offerRound(
        [
          { status: "open", expiresAt: inMin(12) },
          { status: "open", expiresAt: inMin(4) },
          { status: "declined", expiresAt: inMin(12) },
        ],
        now,
      ),
    ).toEqual({ open: 2, allSaidNo: false, minutesLeft: 12 });
    expect(
      offerRound(
        [
          { status: "declined", expiresAt: inMin(12) },
          { status: "open", expiresAt: inMin(-1) },
        ],
        now,
      ),
    ).toEqual({ open: 0, allSaidNo: true, minutesLeft: 0 });
    expect(offerRound([{ status: "accepted", expiresAt: inMin(10) }], now)?.allSaidNo).toBe(false);
  });

  it("preselects the best three", () => {
    expect(defaultPicks(["a", "b", "c", "d"])).toEqual(["a", "b", "c"]);
    expect(defaultPicks(["a"])).toEqual(["a"]);
  });
});
