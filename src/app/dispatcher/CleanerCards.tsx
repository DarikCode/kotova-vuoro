import { motion } from "motion/react";
import { CleanerInfo } from "@/app/dispatcher/CleanerInfo";
import { CleanerMenu } from "@/app/dispatcher/CleanerMenu";
import { VisitBlock } from "@/app/dispatcher/VisitBlock";
import { useI18n } from "@/i18n/useI18n";
import type { BoardModel } from "@/lib/board";
import type { Cleaner } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Phone day view: one card per cleaner with a time-ordered list of visits. */
export function CleanerCards({
  board,
  onReportSick,
}: {
  board: BoardModel;
  onReportSick: (c: Cleaner) => void;
}) {
  const { t } = useI18n();
  return (
    <ul aria-label={t("board.timeline")} className="m-0 list-none divide-y divide-line card overflow-hidden p-0">
      {board.rows.map((row) => (
        <motion.li
          key={row.cleaner.id}
          layout="position"
          className={cn("px-2 py-2.5", row.sick && "sick-pulse bg-danger-soft/30")}
        >
          <div className="flex items-center gap-1">
            <CleanerMenu cleaner={row.cleaner} sick={row.sick} onReportSick={onReportSick} />
            <CleanerInfo row={row} />
          </div>
          {row.visits.length > 0 && (
            <div role="list" aria-label={row.cleaner.name} className="mt-2 grid gap-1.5 pl-12">
              {row.visits.map((v) => (
                <VisitBlock key={v.visit.id} view={v} variant="card" />
              ))}
            </div>
          )}
          {row.visits.length === 0 && (
            <p className="m-0 mt-1 pl-12 text-xs text-muted">{t("row.noVisits")}</p>
          )}
        </motion.li>
      ))}
    </ul>
  );
}
