import { describe, expect, it } from "vitest";
import { composeLink, noticeDay, noticeText, noticeTime, type NoticeFacts } from "@/lib/notices";

const TZ = "Europe/Helsinki";
const at = (iso: string) => new Date(`${iso}+02:00`);

const moved: NoticeFacts = {
  kind: "moved",
  oldStartsAt: at("2026-12-08T09:00:00"),
  oldEndsAt: at("2026-12-08T11:00:00"),
  newStartsAt: at("2026-12-09T13:30:00"),
  newEndsAt: at("2026-12-09T15:30:00"),
  newCleanerName: "Aino",
  address: "Kotikatu 1",
};

describe("notice times", () => {
  it("writes the day the customer's way", () => {
    expect(noticeDay(moved.oldStartsAt, TZ, "fi")).toBe("ti 8.12.");
    expect(noticeDay(moved.oldStartsAt, TZ, "en")).toBe("Tue 8 Dec");
    expect(noticeDay(moved.oldStartsAt, TZ, "sv")).toBe("tis 8/12");
  });
  it("and the time span, in the company's zone", () => {
    expect(noticeTime(moved.newStartsAt, moved.newEndsAt, TZ, "fi")).toBe("ke 9.12. klo 13.30–15.30");
    expect(noticeTime(moved.newStartsAt, moved.newEndsAt, TZ, "en")).toBe("Wed 9 Dec, 13:30–15:30");
    expect(noticeTime(moved.oldStartsAt, moved.oldEndsAt, TZ, "sv")).toBe("tis 8/12 kl. 9.00–11.00");
  });
});

describe("notice texts", () => {
  it("tells about a move with the new and old time", () => {
    const t = noticeText(moved, "fi", "Kotova Oy", TZ);
    expect(t.subject).toBe("Siivouskäyntinne aika muuttui");
    expect(t.body).toBe(
      "Hei! Siivouskäyntinne osoitteessa Kotikatu 1 on siirretty. Uusi aika: ke 9.12. klo 13.30–15.30 (aiemmin ti 8.12. klo 9.00–11.00). Jos aika ei sovi, vastaa tähän viestiin. Ystävällisin terveisin Kotova Oy",
    );
  });
  it("tells about a cancellation with the old time", () => {
    expect(noticeText({ ...moved, kind: "cancelled" }, "en", "Kotova Oy", TZ).body).toContain("your cleaning visit on Tue 8 Dec, 9:00–11:00 at Kotikatu 1 has been cancelled");
  });
  it("names only the new cleaner's first name", () => {
    expect(noticeText({ ...moved, kind: "cleaner_changed" }, "sv", "Kotova Oy", TZ).body).toContain("er städare den här gången Aino");
  });
  it("has every kind in every language", () => {
    for (const lang of ["fi", "en", "sv"] as const)
      for (const kind of ["moved", "cancelled", "cleaner_changed"] as const) {
        const t = noticeText({ ...moved, kind }, lang, "X", TZ);
        expect(t.subject).not.toBe("");
        expect(t.body).not.toMatch(/\{\w+\}/);
      }
  });
});

describe("compose links", () => {
  it("opens a text message to the number, text filled in", () => {
    expect(composeLink("sms", "+358 40 123 4567", "s", "Hei & moi")).toBe("sms:+358401234567?body=Hei%20%26%20moi");
  });
  it("opens an email with subject and text", () => {
    expect(composeLink("email", " asiakas@example.fi ", "Aika muuttui", "Hei!")).toBe("mailto:asiakas@example.fi?subject=Aika%20muuttui&body=Hei!");
  });
  it("needs somewhere to send it", () => {
    expect(composeLink("sms", null, "s", "b")).toBeNull();
    expect(composeLink("email", "  ", "s", "b")).toBeNull();
  });
});
