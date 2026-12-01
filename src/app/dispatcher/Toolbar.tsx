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

function Counter({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className={cn("min-w-0 rounded-lg px-2 py-2 sm:min-w-24 sm:px-3", tone)}>
      {/* The animated digits are decorative; the sr-only text is what gets read. */}
      <div aria-hidden="true" className="font-display text-2xl font-extrabold tabular-nums">
        <SlidingNumber number={value} />
      </div>
      <span className="sr-only">{value} </span>
      <div className="truncate text-[11px] font-medium sm:text-xs">{label}</div>
    </div>
  );
}

export function Toolbar({ data, counts, canUndo }: { data: DemoData; counts: Summary; canUndo: boolean }) {
  const { t, lang } = useI18n();
  const other = counts.moved + counts.escalated + counts.external + counts.cancelled;

  const undo = async () => showToast((await appStore.undo()) ? t("action.undone") : t("action.nothingToUndo"));

  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h1 className="m-0 text-3xl font-extrabold text-brand">{t("board.title")}</h1>
          <LiveBadge />
        </div>
        <p className="m-0 text-sm text-muted">
          {t("board.subtitle", { date: formatDate(data.date, lang), time: formatTime(data.nowMin) })}
        </p>
      </div>
      <div className="flex w-full flex-wrap items-end gap-2 sm:w-auto">
        <div
          role="group"
          aria-label={t("board.countsLabel")}
          className="grid w-full auto-cols-fr grid-flow-col gap-2 sm:flex sm:w-auto"
        >
          <Counter label={t("status.uncovered")} value={counts.uncovered} tone="bg-danger-soft text-danger" />
          <Counter label={t("status.covered")} value={counts.covered} tone="bg-success-soft text-accent-strong" />
          <Counter label={t("status.warning")} value={counts.warning} tone="bg-warning-soft text-warning" />
          <Counter label={t("status.planned")} value={counts.planned} tone="bg-planned-soft text-brand" />
          {other > 0 && <Counter label={t("board.others")} value={other} tone="bg-surface-2 text-muted" />}
        </div>
        <Button variant="outline" onClick={() => void undo()} disabled={!canUndo} className="min-h-11">
          <Undo2 aria-hidden="true" />
          {t("action.undo")}
        </Button>
      </div>
    </div>
  );
}
