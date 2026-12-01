import { motion } from "motion/react";
import { CleanerInfo } from "@/app/dispatcher/CleanerInfo";
import { CleanerMenu } from "@/app/dispatcher/CleanerMenu";
import { GapBlock, VisitBlock } from "@/app/dispatcher/VisitBlock";
import { useI18n } from "@/i18n/useI18n";
import { TIMELINE_END_MIN, TIMELINE_START_MIN, type BoardModel } from "@/lib/board";
import { formatTime } from "@/lib/time";
import type { Cleaner } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ROW_BANDS, SERVICE_BADGE } from "@/app/dispatcher/serviceStyle";
import type { Skill } from "@/lib/types";

const LEGEND: Skill[] = ["basic", "windows", "moveout", "deep", "pets"];

const SPAN = TIMELINE_END_MIN - TIMELINE_START_MIN;
const pct = (min: number) => `${((Math.min(Math.max(min, TIMELINE_START_MIN), TIMELINE_END_MIN) - TIMELINE_START_MIN) / SPAN) * 100}%`;

/** Desktop day view: one row per cleaner on a 07–20 schedule grid. */
export function Timeline({
  board,
  nowMin,
  onReportSick,
  onFind,
}: {
  board: BoardModel;
  nowMin: number;
  onReportSick: (c: Cleaner) => void;
  onFind: (visitId: string) => void;
}) {
  const { t } = useI18n();
  const hourLines = board.hours.slice(1, -1);

  return (
    <section aria-label={t("board.timeline")} className="card overflow-hidden rounded-2xl">
      {/* Hour axis */}
      <div className="grid grid-cols-[17rem_1fr] border-b text-xs text-muted">
        <div className="flex items-center px-4 font-medium">
          {t("board.cleaner")} <span className="ml-1.5 tabular text-muted/80">{board.rows.length}</span>
        </div>
        <div className="@container relative h-11" aria-hidden="true">
          {board.hours.slice(0, -1).map((m, i) => (
            <span
              key={m}
              // Narrow grid: every second hour, and none at the clipped right edge.
              className={cn(
                "absolute top-0 h-full items-center pl-2 text-[11px] font-medium tracking-[0.02em] tabular",
                i % 2 === 1 || i === board.hours.length - 2 ? "hidden @[52rem]:flex" : "flex",
              )}
              style={{ left: pct(m) }}
            >
              {formatTime(m)}
            </span>
          ))}
          <span
            className="absolute bottom-0 z-10 -translate-x-1/2 translate-y-1/2 rounded-full bg-brand px-1.5 py-px text-[10px] font-semibold text-brand-fg tabular"
            style={{ left: pct(nowMin) }}
          >
            {formatTime(nowMin)}
          </span>
        </div>
      </div>

      <ul className="m-0 list-none p-0">
        {board.rows.map((row, i) => (
          <motion.li
            key={row.cleaner.id}
            layout="position"
            className={cn("grid grid-cols-[17rem_1fr] border-b border-line/70 last:border-b-0", row.sick && "sick-pulse")}
          >
            <div className="flex items-center gap-1 border-r py-1.5 pl-1 pr-3">
              <CleanerMenu cleaner={row.cleaner} sick={row.sick} onReportSick={onReportSick} />
              <CleanerInfo row={row} />
            </div>
            <div className="relative h-16">
              {/* The row's colour band, then the past and hour lines */}
              <span
                aria-hidden="true"
                className={cn("absolute inset-x-1.5 inset-y-[7px] rounded-xl", row.sick ? "bg-danger-soft/70" : ROW_BANDS[i % ROW_BANDS.length])}
              />
              <span aria-hidden="true" className="absolute inset-y-0 left-0 bg-surface-2/50" style={{ width: pct(nowMin) }} />
              {hourLines.map((m) => (
                <span key={m} aria-hidden="true" className="absolute inset-y-0 w-px bg-line/60" style={{ left: pct(m) }} />
              ))}
              <span aria-hidden="true" className="absolute inset-y-0 z-[5] w-0.5 -translate-x-1/2 bg-brand/70" style={{ left: pct(nowMin) }} />
              <div role="list" aria-label={row.cleaner.name}>
                {row.visits.map((v) => (
                  <VisitBlock key={v.visit.id} view={v} variant="timeline" />
                ))}
              </div>
              {row.gaps.map((v) => (
                <GapBlock key={v.visit.id} view={v} variant="timeline" onFind={onFind} />
              ))}
              {row.visits.length === 0 && row.gaps.length === 0 && (
                <span className="absolute inset-y-0 left-4 flex items-center text-xs text-muted">{t("row.noVisits")}</span>
              )}
            </div>
          </motion.li>
        ))}
      </ul>

      {/* Legend for the letter badges on the shift pills */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line/70 bg-surface/60 px-4 py-2.5 text-xs text-muted">
        <span className="font-semibold text-text">{t("board.legend")}</span>
        {LEGEND.map((s) => (
          <span key={s} className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className={cn("grid size-4 place-items-center rounded-[4px] font-display text-[9px] font-extrabold", SERVICE_BADGE[s])}
            >
              {t(`skill.${s}`)[0]!.toUpperCase()}
            </span>
            {t(`skill.${s}`)}
          </span>
        ))}
      </div>
    </section>
  );
}
