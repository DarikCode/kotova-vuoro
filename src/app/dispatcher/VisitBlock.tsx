import { AlertTriangle, CircleCheck, CirclePlay } from "lucide-react";
import { motion } from "motion/react";
import { useSkillText } from "@/app/dispatcher/SkillList";
import { useI18n } from "@/i18n/useI18n";
import type { VisitView } from "@/lib/board";
import { cn } from "@/lib/utils";

const TONE: Record<string, string> = {
  planned: "border-brand/25 bg-planned-soft text-brand",
  covered: "border-accent-strong/40 bg-success-soft text-accent-strong",
  warning: "border-warning/50 bg-warning-soft text-warning",
  uncovered: "border-danger/50 bg-danger-soft text-danger",
  escalated: "border-warning/50 bg-warning-soft text-warning",
  moved: "border-line bg-surface-2 text-muted",
  external: "border-line bg-surface-2 text-muted",
  cancelled: "border-line bg-surface-2 text-muted",
};

/**
 * One visit. `layoutId` lets Motion slide the block from Aino's row to the
 * uncovered lane and on to its new cleaner, so the dispatcher sees where it went.
 */
export function VisitBlock({ view, variant }: { view: VisitView; variant: "timeline" | "card" }) {
  const { t } = useI18n();
  const skillText = useSkillText();
  const { visit, customer, districtName, timeRange } = view;
  const label = t("visit.aria", {
    time: timeRange,
    customer: customer.name,
    district: districtName,
    status: t(`status.${visit.status}`),
  });
  const details = [label, t("visit.skills", { skills: skillText(visit.requiredSkills) })];
  if (view.checkIn !== "none") details.push(t(`checkin.${view.checkIn}`));
  if (visit.overrideReason) details.push(t("visit.override", { reason: visit.overrideReason }));

  return (
    <motion.div
      layoutId={visit.id}
      transition={{ type: "spring", stiffness: 420, damping: 38 }}
      role="listitem"
      aria-label={details.join(". ")}
      title={details.join("\n")}
      className={cn(
        "overflow-hidden rounded-md border text-left",
        TONE[visit.status],
        variant === "timeline"
          ? "absolute inset-y-1.5 px-2 py-1"
          : "flex items-center justify-between gap-3 px-3 py-2",
      )}
      style={variant === "timeline" ? { left: `${view.leftPct}%`, width: `${view.widthPct}%` } : undefined}
    >
      <div className="min-w-0">
        <div className="flex items-center gap-1 truncate text-xs font-semibold tabular-nums">
          {visit.status === "warning" && <AlertTriangle aria-hidden="true" className="size-3 shrink-0" />}
          {timeRange}
          {view.checkIn === "in" && <CirclePlay aria-hidden="true" className="size-3 shrink-0 text-brand-2" />}
          {view.checkIn === "out" && <CircleCheck aria-hidden="true" className="size-3 shrink-0 text-accent-strong" />}
        </div>
        <div className="truncate text-xs text-text">{customer.name}</div>
        {variant === "card" && <div className="truncate text-xs text-muted">{districtName}</div>}
      </div>
      {variant === "card" && (
        <span className="shrink-0 text-xs font-medium">
          {view.checkIn === "none" ? t(`status.${visit.status}`) : t(`checkin.${view.checkIn}`)}
        </span>
      )}
    </motion.div>
  );
}
