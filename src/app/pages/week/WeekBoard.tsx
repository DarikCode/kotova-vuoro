import { PersonAvatar } from "@/app/PersonAvatar";
import { AlertTriangle } from "lucide-react";
import type { Visit } from "@/app/visits";
import { useI18n } from "@/i18n/useI18n";
import { currentProblems, isAway, type PlanContext } from "@/lib/assign";
import { addDays, formatClock, weekdayName } from "@/lib/datetime";
import { formatHours } from "@/lib/planning";
import { toPlanVisit } from "@/app/pages/week/plan";
import { weekdayOf } from "@/lib/recurrence";
import { cn } from "@/lib/utils";

export interface BoardRow {
  /** null = the row of visits nobody has yet. */
  cleanerId: string | null;
  name: string;
  weeklyMaxMin: number | null;
}

/**
 * Cleaners down the side, Monday to Sunday across. Each visit is a small
 * card; choosing one (planners only) opens the assign sheet.
 */
export function WeekBoard({
  caption,
  monday,
  today,
  rows,
  visits,
  ctx,
  timeZone,
  onOpen,
}: {
  caption: string;
  monday: string;
  today: string;
  rows: BoardRow[];
  visits: Visit[];
  ctx: PlanContext;
  timeZone: string;
  onOpen: ((visit: Visit) => void) | null;
}) {
  const { t, lang } = useI18n();
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));

  return (
    <div className="overflow-x-auto rounded-2xl bg-bg shadow-group">
      <table className="w-full min-w-[1040px] table-fixed border-collapse text-left">
        <caption className="sr-only">{caption}</caption>
        <colgroup>
          <col className="w-[188px]" />
          {days.map((d) => (
            <col key={d} />
          ))}
        </colgroup>
        <thead>
          <tr className="border-b border-line-soft">
            <th scope="col" className="sticky left-0 z-10 bg-bg px-4 py-2.5 text-[13px] font-semibold text-muted">
              {t("week.cleaner")}
            </th>
            {days.map((d) => (
              <th key={d} scope="col" className="px-2 py-2.5 text-[13px] font-semibold">
                <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5", d === today ? "bg-accent-solid text-accent-fg" : "text-muted")}>
                  <span className="first-letter:uppercase">{weekdayName(weekdayOf(d), lang, "short")}</span>
                  <span className="tabular">{`${Number(d.slice(8))}.${Number(d.slice(5, 7))}.`}</span>
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const mine = visits.filter((v) => v.cleanerId === row.cleanerId);
            const planned = mine.filter((v) => v.status === "planned").reduce((s, v) => s + v.durationMin, 0);
            const over = row.weeklyMaxMin !== null && planned > row.weeklyMaxMin;
            return (
              <tr key={row.cleanerId ?? "none"} className="border-b border-line-soft last:border-b-0">
                <th scope="row" className="sticky left-0 z-10 bg-bg px-4 py-2.5 align-top font-normal">
                  {row.cleanerId ? (
                    <div className="flex items-center gap-2.5">
                      <PersonAvatar userId={row.cleanerId} name={row.name} size={30} />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold">{row.name}</div>
                        {row.weeklyMaxMin !== null ? (
                          <div className={cn("text-xs tabular", over ? "font-semibold text-warning" : "text-muted")}>
                            <span aria-hidden="true">
                              {t("week.load", { planned: `${formatHours(planned, lang)} h`, max: `${formatHours(row.weeklyMaxMin, lang)} h` })}
                            </span>
                            <span className="sr-only">
                              {t("week.loadLabel", { planned: `${formatHours(planned, lang)} h`, max: `${formatHours(row.weeklyMaxMin, lang)} h` })}
                            </span>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-sm font-semibold text-warning">
                      <AlertTriangle className="size-4" aria-hidden="true" />
                      {row.name}
                      <span className="tabular">({mine.filter((v) => v.status === "planned").length})</span>
                    </div>
                  )}
                </th>
                {days.map((d) => (
                  <td key={d} className={cn("px-1.5 py-1.5 align-top", d === today && "bg-accent-soft/40")}>
                    {row.cleanerId && isAway(ctx, row.cleanerId, d) ? (
                      <div className="mb-1 rounded-[10px] bg-fill px-2 py-1.5 text-xs font-medium text-muted">{t("today.away")}</div>
                    ) : null}
                    <ul className="m-0 flex list-none flex-col gap-1 p-0">
                      {mine
                        .filter((v) => v.onDate === d)
                        .map((v) => (
                          <li key={v.id}>
                            <VisitCard visit={v} ctx={ctx} timeZone={timeZone} onOpen={onOpen} />
                          </li>
                        ))}
                    </ul>
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function VisitCard({ visit: v, ctx, timeZone, onOpen }: { visit: Visit; ctx: PlanContext; timeZone: string; onOpen: ((visit: Visit) => void) | null }) {
  const { t } = useI18n();
  const problems = currentProblems(ctx, toPlanVisit(v));
  const hard = problems.some((p) => p.hard);
  const cancelled = v.status === "cancelled";
  const className = cn(
    "flex w-full flex-col gap-0.5 rounded-[10px] px-2 py-1.5 text-left text-xs leading-snug transition-colors",
    cancelled
      ? "bg-fill text-muted"
      : !v.cleanerId
        ? "bg-warning-soft text-text"
        : "bg-accent-soft text-text",
    hard && "ring-[1.5px] ring-danger ring-inset",
    !hard && problems.length > 0 && "ring-[1.5px] ring-warning ring-inset",
    onOpen && "cursor-pointer hover:brightness-[0.97] focus-visible:ring-[3px] focus-visible:ring-accent/40 focus-visible:outline-none",
  );
  const content = (
    <>
      <span className={cn("flex items-center gap-1 font-semibold tabular", cancelled && "line-through")}>
        {formatClock(v.startsAt, timeZone)}
        {problems.length ? (
          <>
            <AlertTriangle className={cn("size-3", hard ? "text-danger" : "text-warning")} aria-hidden="true" />
            <span className="sr-only">{`, ${t("week.problemMark")}`}</span>
          </>
        ) : null}
        {v.publishPending ? (
          <>
            <span className="ml-auto size-1.5 shrink-0 rounded-full bg-accent-solid" aria-hidden="true" title={t("week.pendingMark")} />
            <span className="sr-only">{`, ${t("week.pendingMark")}`}</span>
          </>
        ) : null}
      </span>
      <span className={cn("truncate", cancelled && "line-through")}>{v.customerName}</span>
    </>
  );
  return onOpen ? (
    <button type="button" className={className} onClick={() => onOpen(v)}>
      {content}
    </button>
  ) : (
    <div className={className}>{content}</div>
  );
}
