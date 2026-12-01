import type { ReactNode } from "react";
import { Undo2 } from "lucide-react";
import { appStore } from "@/app/appStore";
import { SlidingNumber } from "@/components/animate-ui/primitives/texts/sliding-number";
import { LiveBadge } from "@/components/LiveBadge";
import { showToast } from "@/components/Toast";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/i18n";
import { useI18n } from "@/i18n/useI18n";
import type { Summary } from "@/lib/logic";
import { formatTime } from "@/lib/time";
import type { DemoData } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * One figure in the status strip. The marker matches the colour of that state
 * on the grid, so the strip doubles as the grid's legend.
 */
function Counter({ label, value, marker, alert = false }: { label: string; value: number; marker: string; alert?: boolean }) {
  return (
    <div
      className={cn(
        "flex h-10 min-w-0 items-center gap-2 rounded-full border px-3.5 text-sm transition-colors",
        alert ? "border-danger/30 bg-danger-soft text-danger" : "border-line bg-bg text-text",
      )}
    >
      <span aria-hidden="true" className={cn("size-2.5 shrink-0 rounded-[3px]", marker)} />
      {/* The animated digits are decorative; the sr-only text is what gets read. */}
      <span aria-hidden="true" className="font-display text-base font-extrabold tabular-nums">
        <SlidingNumber number={value} />
      </span>
      <span className="sr-only">{value} </span>
      <span className={cn("truncate text-[13px]", alert ? "font-semibold" : "text-muted")}>{label}</span>
    </div>
  );
}

export function Toolbar({
  data,
  counts,
  canUndo,
  guide,
}: {
  data: DemoData;
  counts: Summary;
  canUndo: boolean;
  /** The demo guide's toggle, shown beside the date. */
  guide?: ReactNode;
}) {
  const { t, lang } = useI18n();
  const other = counts.moved + counts.escalated + counts.external + counts.cancelled;

  const undo = async () => showToast((await appStore.undo()) ? t("action.undone") : t("action.nothingToUndo"));

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h1 className="m-0 font-display text-[28px] leading-9 font-extrabold tracking-[-0.01em] text-brand">{t("board.title")}</h1>
          {guide}
        </div>
        <p className="m-0 mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-muted">
          <span className="tabular">{t("board.subtitle", { date: formatDate(data.date, lang), time: formatTime(data.nowMin) })}</span>
          <LiveBadge />
        </p>
      </div>
      <div className="flex w-full flex-wrap items-center justify-end gap-3 sm:w-auto">
        <div
          role="group"
          aria-label={t("board.countsLabel")}
          className="flex flex-wrap items-center gap-2"
        >
          <Counter label={t("status.uncovered")} value={counts.uncovered} marker={counts.uncovered > 0 ? "bg-danger" : "border border-dashed border-danger"} alert={counts.uncovered > 0} />
          <Counter label={t("status.covered")} value={counts.covered} marker="bg-ok" />
          <Counter label={t("status.warning")} value={counts.warning} marker="bg-warning" />
          <Counter label={t("status.planned")} value={counts.planned} marker="bg-brand-2" />
          {other > 0 && <Counter label={t("board.others")} value={other} marker="bg-line-strong" />}
        </div>
        <Button variant="outline" onClick={() => void undo()} disabled={!canUndo} className="min-h-11">
          <Undo2 aria-hidden="true" />
          {t("action.undo")}
        </Button>
      </div>
    </div>
  );
}
