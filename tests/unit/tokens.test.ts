import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/*
 * Guards the design tokens: every text/background pair the UI uses must
 * meet WCAG AA (4.5:1 for normal text).
 */
const css = readFileSync(new URL("../../src/styles/tokens.css", import.meta.url), "utf8");
const read = (block: string) => Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1]!, m[2]!]));
const [rootCss, phoneCss] = css.split(".theme-phone {") as [string, string];
const tokens = read(rootCss);
// The phone app's light palette replaces the dark one where it sets a value.
const phone = { ...tokens, ...read(phoneCss) };

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

const PAIRS: [fg: string, bg: string][] = [
  ["text", "bg"],
  ["text", "ground"],
  ["text", "sidebar"],
  ["text", "fill"],
  ["text", "accent-soft"],
  ["muted", "bg"],
  ["muted", "ground"],
  ["muted", "sidebar"],
  ["muted", "fill"],
  ["accent", "bg"],
  ["accent", "accent-soft"],
  ["accent", "accent-soft-2"],
  ["accent", "ground"],
  ["accent", "fill"],
  ["accent-fg", "accent-solid"],
  ["accent-fg", "accent-hover"],
  ["accent-fg", "navy"],
  ["danger", "bg"],
  ["danger", "danger-soft"],
  ["accent-fg", "danger-solid"],
  ["muted", "accent-soft"],
  ["text", "fill-strong"],
  ["text", "warning-soft"],
  ["text", "danger-soft"],
  ["warning", "warning-soft"],
  ["warning", "bg"],
  ["success", "success-soft"],
  ["success", "bg"],
];

describe("design tokens", () => {
  it.each(PAIRS)("%s on %s meets WCAG AA (4.5:1)", (fg, bg) => {
    expect(tokens[fg], fg).toBeDefined();
    expect(tokens[bg], bg).toBeDefined();
    expect(contrast(tokens[fg]!, tokens[bg]!)).toBeGreaterThanOrEqual(4.5);
  });
});

const PHONE_PAIRS: [fg: string, bg: string][] = [
  ...PAIRS.filter(([, bg]) => bg !== "sidebar"),
  ["orange-fg", "orange"],
  ["sidebar-fg", "sidebar"],
  ["sidebar-muted", "sidebar"],
  ["text", "orange"],
];

describe("phone app tokens (light)", () => {
  it.each(PHONE_PAIRS)("%s on %s meets WCAG AA (4.5:1)", (fg, bg) => {
    expect(phone[fg], fg).toBeDefined();
    expect(phone[bg], bg).toBeDefined();
    expect(contrast(phone[fg]!, phone[bg]!)).toBeGreaterThanOrEqual(4.5);
  });
});
