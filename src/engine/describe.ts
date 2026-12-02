/**
 * Plain-language explanations of the rules engine's results: why a cleaner
 * can't take a visit, why an action was refused, what an activity-log line says.
 */
import { engineEn, engineFi, type EngineMessageKey } from "@/engine/messages";
import type { ActionError, Violation } from "@/engine/logic";
import { getCleaner, getVisit } from "@/engine/logic";
import { formatTime } from "@/engine/time";
import type { DemoData, LogEntry } from "@/engine/types";
import { formatDuration, interpolate, type Lang, type Params } from "@/i18n/format";

export type EngineTranslate = (key: EngineMessageKey, params?: Params) => string;

export function engineTranslator(lang: Lang): EngineTranslate {
  const dict = lang === "en" ? engineEn : engineFi;
  return (key, params) => interpolate(dict[key], params);
}

/** Human explanation of why a cleaner can't (or can only with an override) take a visit. */
export function describeViolation(t: EngineTranslate, data: DemoData, v: Violation): string {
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

export function describeError(t: EngineTranslate, data: DemoData, e: ActionError): string {
  if (e.code === "RULE_BLOCKED") {
    return t("error.RULE_BLOCKED", { reasons: e.violations.map((v) => describeViolation(t, data, v)).join("; ") });
  }
  return t(`error.${e.code}`);
}

/** One activity-log line, e.g. "07:45 Perhe Aaltonen → Mikko Salonen". */
export function describeLog(t: EngineTranslate, data: DemoData, entry: LogEntry): string {
  const visit = entry.visitId ? data.visits.find((v) => v.id === entry.visitId) : undefined;
  const customer = visit ? data.customers.find((c) => c.id === visit.customerId) : undefined;
  return t(`log.${entry.type}`, {
    cleaner: entry.cleanerId ? getCleaner(data, entry.cleanerId).name : "",
    visit: visit ? `${formatTime(visit.startMin)} ${customer?.name ?? ""}`.trim() : "",
    text: entry.text ?? "",
  });
}
