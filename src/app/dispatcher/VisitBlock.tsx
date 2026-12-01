import { AlertTriangle, CircleCheck, CirclePlay } from "lucide-react";
import { motion } from "motion/react";
import { useSkillText } from "@/app/dispatcher/SkillList";
import { useI18n } from "@/i18n/useI18n";
import type { VisitView } from "@/lib/board";
import { cn } from "@/lib/utils";
import { mainService, SERVICE_BADGE } from "@/app/dispatcher/serviceStyle";

/** Phone list rows keep tinted backgrounds; on the grid every shift is a white pill. */
const TONE: Record<string, string> = {
  planned: "border-planned-line bg-planned-soft text-brand",
  covered: "border-accent-strong/35 bg-success-soft text-accent-strong",
  warning: "border-warning/45 bg-warning-soft text-warning",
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
        "overflow-hidden text-left",
        variant === "timeline"
          ? cn(
              "@container absolute inset-y-2.5 z-[6] rounded-lg border bg-bg px-1.5 [box-shadow:0_1px_2px_rgb(0_12_84/0.08),0_2px_6px_-2px_rgb(0_12_84/0.10)] transition-shadow hover:z-[7] hover:[box-shadow:var(--shadow-lift)]",
              visit.status === "warning" ? "border-warning/50" : visit.status === "covered" ? "border-accent-strong/45 ring-2 ring-ok/30" : "border-line",
            )
          : cn("flex items-center justify-between gap-3 rounded-md border px-3 py-1.5", TONE[visit.status]),
      )}
      style={variant === "timeline" ? { left: `${view.leftPct}%`, width: `${view.widthPct}%` } : undefined}
    >
      {variant === "timeline" ? (
        <div className="flex h-full min-w-0 items-center gap-1.5">
          <span
            aria-hidden="true"
            className={cn(
              "hidden size-5 shrink-0 place-items-center rounded-[5px] font-display text-[10px] font-extrabold @[7.5rem]:grid",
              visit.status === "warning" ? "bg-warning text-white" : SERVICE_BADGE[mainService(visit.requiredSkills)],
            )}
          >
            {visit.status === "warning" ? <AlertTriangle className="size-3" /> : t(`skill.${mainService(visit.requiredSkills)}`)[0]!.toUpperCase()}
          </span>
          <span className="min-w-0 leading-tight">
            <span className="flex min-w-0 items-center gap-1 text-[11px] font-bold tracking-[0.01em] whitespace-nowrap text-text tabular-nums">
              {/* Narrow pill: start time only, never a clipped glyph. */}
              <span className="@[6.5rem]:hidden">{timeRange.split("–")[0]}</span>
              <span className="hidden @[6.5rem]:inline">{timeRange}</span>
              {view.checkIn === "in" && <CirclePlay aria-hidden="true" className="size-3 shrink-0 text-brand-2" />}
              {view.checkIn === "out" && <CircleCheck aria-hidden="true" className="size-3 shrink-0 text-accent-strong" />}
            </span>
            <span className="block truncate text-[11px] text-muted">{customer.name}</span>
          </span>
        </div>
      ) : (
        <>
          <div className="flex min-w-0 items-baseline gap-2.5">
            <span className="w-[5.5rem] shrink-0 text-xs font-semibold tabular-nums">{timeRange}</span>
            <span className="truncate text-[13px] font-medium text-text">{customer.name}</span>
            <span className="hidden truncate text-xs text-muted min-[400px]:inline">{districtName}</span>
          </div>
          {(visit.status !== "planned" || view.checkIn !== "none") && (
            <span className="shrink-0 text-xs font-semibold">
              {view.checkIn === "none" ? t(`status.${visit.status}`) : t(`checkin.${view.checkIn}`)}
            </span>
          )}
        </>
      )}
    </motion.div>
  );
}

/**
 * A visit the sick cleaner can no longer do: a dashed gap on their own row.
 * Clicking it opens the coverage panel on that visit.
 */
export function GapBlock({ view, variant, onFind }: { view: VisitView; variant: "timeline" | "card"; onFind: (visitId: string) => void }) {
  const { t } = useI18n();
  const { visit, customer, timeRange } = view;
  return (
    <button
      type="button"
      onClick={() => onFind(visit.id)}
      className={cn(
        "cursor-pointer overflow-hidden border border-dashed border-danger/70 bg-bg text-left text-danger transition-colors hover:bg-danger-soft",
        variant === "timeline"
          ? "@container absolute inset-y-2.5 z-[6] rounded-lg px-1.5"
          : "flex min-h-11 w-full items-center justify-between gap-3 px-3 py-2",
      )}
      style={variant === "timeline" ? { left: `${view.leftPct}%`, width: `${view.widthPct}%` } : undefined}
    >
      <span className="flex h-full min-w-0 items-center gap-1.5">
        {variant === "timeline" && (
          <span aria-hidden="true" className="hidden size-5 shrink-0 place-items-center rounded-[5px] bg-danger font-display text-[11px] font-extrabold text-white @[7.5rem]:grid">
            !
          </span>
        )}
        <span className="min-w-0 leading-tight">
          <span className="sr-only">{t("status.uncovered")}: </span>
          <span className="block text-[11px] font-bold whitespace-nowrap tabular-nums">
            {variant === "timeline" ? (
              <>
                <span className="@[6.5rem]:hidden">{timeRange.split("–")[0]}</span>
                <span className="hidden @[6.5rem]:inline">{timeRange}</span>
              </>
            ) : (
              timeRange
            )}
          </span>
          <span className="block truncate text-[11px] text-text">{customer.name}</span>
          <span className="sr-only"> – {t("lane.find")}</span>
        </span>
      </span>
      {variant === "card" && <span className="shrink-0 text-xs font-semibold">{t("status.uncovered")}</span>}
    </button>
  );
}
