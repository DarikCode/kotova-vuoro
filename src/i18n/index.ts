/**
 * Translation helpers. Pure functions (no React) so they are unit-tested;
 * src/i18n/useI18n.ts binds them to the current language.
 */
import { en } from "@/i18n/en";
import { fi, type MessageKey } from "@/i18n/fi";
import type { ActionError, Violation } from "@/lib/logic";
import { getCleaner, getVisit } from "@/lib/logic";
import { formatTime } from "@/lib/time";
import type { DemoData, Lang, LogEntry } from "@/lib/types";

export type { MessageKey };
export const DICTIONARIES: Record<Lang, Record<MessageKey, string>> = { fi, en };
export const LANGS: Lang[] = ["fi", "en"];

export type Params = Record<string, string | number>;
export type Translate = (key: MessageKey, params?: Params) => string;

/** Fills `{name}` placeholders. Unknown placeholders are left visible so they get noticed. */
export function interpolate(template: string, params: Params = {}): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  );
}

export function translator(lang: Lang): Translate {
  const dict = DICTIONARIES[lang];
  return (key, params) => interpolate(dict[key] ?? fi[key] ?? key, params);
}

/** 90 -> "1 h 30 min", 45 -> "45 min", 120 -> "2 h". Same format in both languages. */
export function formatDuration(min: number): string {
  const abs = Math.abs(Math.round(min));
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** "1.12.2026" (fi) / "1 Dec 2026" (en) */
export function formatDate(iso: string, lang: Lang): string {
  const date = new Date(`${iso}T12:00:00`);
  return lang === "fi"
    ? `${date.getDate()}.${date.getMonth() + 1}.${date.getFullYear()}`
    : date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

/** Human explanation of why a cleaner can't (or can only with an override) take a visit. */
export function describeViolation(t: Translate, data: DemoData, v: Violation): string {
  switch (v.code) {
    case "ABSENT":
      return t("rule.ABSENT");
    case "SKILL":
      return t("rule.SKILL", { skills: v.missing.map((s) => t(`skill.${s}`)).join(", ") });
    case "OVERLAP":
      return t("rule.OVERLAP", { time: formatTime(getVisit(data, v.withVisitId).startMin), travel: v.travelMin });
    case "WEEKLY_LIMIT":
      return t("rule.WEEKLY_LIMIT", { amount: formatDuration(v.overByMin) });
    case "DAILY_REST":
      return t("rule.DAILY_REST", { amount: formatDuration(v.restMin) });
  }
}

export function describeError(t: Translate, data: DemoData, e: ActionError): string {
  if (e.code === "RULE_BLOCKED") {
    return t("error.RULE_BLOCKED", { reasons: e.violations.map((v) => describeViolation(t, data, v)).join("; ") });
  }
  return t(`error.${e.code}`);
}

/** One activity-log line, e.g. "07:45 Perhe Aaltonen → Mikko Salonen". */
export function describeLog(t: Translate, data: DemoData, entry: LogEntry): string {
  const visit = entry.visitId ? data.visits.find((v) => v.id === entry.visitId) : undefined;
  const customer = visit ? data.customers.find((c) => c.id === visit.customerId) : undefined;
  return t(`log.${entry.type}`, {
    cleaner: entry.cleanerId ? getCleaner(data, entry.cleanerId).name : "",
    visit: visit ? `${formatTime(visit.startMin)} ${customer?.name ?? ""}`.trim() : "",
    text: entry.text ?? "",
  });
}
