import { motion } from "motion/react";
import { CleanerInfo } from "@/app/dispatcher/CleanerInfo";
import { CleanerMenu } from "@/app/dispatcher/CleanerMenu";
import { VisitBlock } from "@/app/dispatcher/VisitBlock";
import { useI18n } from "@/i18n/useI18n";
import { TIMELINE_END_MIN, TIMELINE_START_MIN, type BoardModel } from "@/lib/board";
import type { Cleaner } from "@/lib/types";
import { cn } from "@/lib/utils";

const SPAN = TIMELINE_END_MIN - TIMELINE_START_MIN;
const pct = (min: number) => `${((min - TIMELINE_START_MIN) / SPAN) * 100}%`;

/** Desktop day view: one row per cleaner on a 07–20 timeline. */
export function Timeline({ board, onReportSick }: { board: BoardModel; onReportSick: (c: Cleaner) => void }) {
  const { t } = useI18n();
  return (
    <section aria-label={t("board.timeline")} className="overflow-hidden rounded-lg border bg-bg">
      {/* Hour axis */}
      <div className="grid grid-cols-[15rem_1fr] border-b bg-surface text-xs text-muted">
        <div className="px-3 py-2 font-medium">{t("board.cleaner")}</div>
        <div className="relative h-8" aria-hidden="true">
          {board.hours.map((m, i) => (
            <span
              key={m}
              className={cn(
                "absolute top-2 tabular-nums",
                i === 0 ? "translate-x-1" : i === board.hours.length - 1 ? "-translate-x-full pr-1" : "-translate-x-1/2",
              )}
              style={{ left: pct(m) }}
            >
              {String(m / 60).padStart(2, "0")}
            </span>
          ))}
        </div>
      </div>

      <ul className="m-0 list-none p-0">
        {board.rows.map((row) => (
          <motion.li
            key={row.cleaner.id}
            layout="position"
            className={cn("grid grid-cols-[15rem_1fr] border-b last:border-b-0", row.sick && "sick-pulse bg-danger-soft/40")}
          >
            <div className="flex items-center gap-1 border-r py-1 pl-1 pr-3">
              <CleanerMenu cleaner={row.cleaner} sick={row.sick} onReportSick={onReportSick} />
              <CleanerInfo row={row} />
            </div>
            <div className="relative h-16">
              {/* Hour grid lines */}
              {board.hours.slice(1, -1).map((m) => (
                <span key={m} aria-hidden="true" className="absolute inset-y-0 w-px bg-line/60" style={{ left: pct(m) }} />
              ))}
              <div role="list" aria-label={row.cleaner.name}>
                {row.visits.map((v) => (
                  <VisitBlock key={v.visit.id} view={v} variant="timeline" />
                ))}
              </div>
              {row.visits.length === 0 && (
                <span className="absolute inset-y-0 left-3 flex items-center text-xs text-muted">
                  {t("row.noVisits")}
                </span>
              )}
            </div>
          </motion.li>
        ))}
      </ul>
    </section>
  );
}
