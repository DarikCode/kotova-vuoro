import { describe, expect, it } from "vitest";
import { formatPhone, normalizePhone } from "@/lib/phone";

describe("normalizePhone", () => {
  it.each([
    ["040 123 4567", "+358401234567"],
    ["040-1234567", "+358401234567"],
    ["+358 40 123 4567", "+358401234567"],
    ["00358401234567", "+358401234567"],
    ["358401234567", "+358401234567"],
    ["(09) 123 4567", "+35891234567"],
    ["+46 70 123 45 67", "+46701234567"],
  ])("%s -> %s", (input, out) => {
    expect(normalizePhone(input)).toBe(out);
  });
  it.each(["", "abc", "123", "+0401234567", "+3584012345678901234"])("refuses %j", (input) => {
    expect(normalizePhone(input)).toBeNull();
  });
});

describe("formatPhone", () => {
  it("groups Finnish mobile numbers", () => {
    expect(formatPhone("+358401234567")).toBe("+358 40 123 4567");
    expect(formatPhone("+46701234567")).toBe("+46701234567");
  });
});
