import { describe, expect, it } from "vitest";
import { DICTIONARIES, errorText, formatDuration, interpolate, translator } from "@/i18n";
import { ERROR_CODES } from "@/lib/errors";
import { ROLES } from "@/lib/roles";

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("dictionaries", () => {
  const fiKeys = Object.keys(DICTIONARIES.fi).sort();
  const enKeys = Object.keys(DICTIONARIES.en).sort();

  it("have exactly the same keys in Finnish and English", () => {
    expect(enKeys).toEqual(fiKeys);
  });

  it.each(fiKeys)("%s: no empty text, same placeholders in both languages", (key) => {
    const fi = DICTIONARIES.fi[key as keyof typeof DICTIONARIES.fi];
    const en = DICTIONARIES.en[key as keyof typeof DICTIONARIES.en];
    expect(fi.trim()).not.toBe("");
    expect(en.trim()).not.toBe("");
    expect(placeholders(en)).toEqual(placeholders(fi));
  });

  it("have a text for every error code and every role", () => {
    for (const code of ERROR_CODES) expect(DICTIONARIES.fi).toHaveProperty(`error.${code}`);
    for (const role of ROLES) {
      expect(DICTIONARIES.fi).toHaveProperty(`role.${role}`);
      expect(DICTIONARIES.fi).toHaveProperty(`role.${role}.hint`);
    }
  });
});

describe("helpers", () => {
  it("interpolates and leaves unknown placeholders visible", () => {
    expect(interpolate("{a} ja {b}", { a: 1 })).toBe("1 ja {b}");
  });

  it("translates in both languages", () => {
    expect(translator("fi")("nav.people")).toBe("Henkilöt");
    expect(translator("en")("people.count", { count: 3 })).toBe("3 people");
    expect(errorText(translator("en"), "last_owner")).toBe("The company needs at least one owner.");
  });

  it.each([
    [45, "45 min"],
    [60, "1 h"],
    [90, "1 h 30 min"],
    [-30, "30 min"],
  ])("formatDuration(%i) = %s", (min, text) => {
    expect(formatDuration(min)).toBe(text);
  });
});
