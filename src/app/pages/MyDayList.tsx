import { CheckCircle2 } from "lucide-react";
import type { MyVisit } from "@/app/visits";
import { Chip } from "@/components/ui/badge";
import { Group } from "@/components/ui/card";
import { formatDuration } from "@/i18n";
import { useI18n } from "@/i18n/useI18n";
import { addDays, dayTile, formatClock, formatDayLong, localDate } from "@/lib/datetime";
import { cn } from "@/lib/utils";

export const minutesOf = (v: MyVisit) => (v.endsAt.getTime() - v.startsAt.getTime()) / 60_000;

/** "1 käynti · 2 h" / "3 käyntiä · 6 h": the count and planned time of some visits. */
export function useVisitTotal() {
  const { t } = useI18n();
  return (visits: MyVisit[]) => {
    const planned = visits.filter((v) => v.status === "planned");
    const time = formatDuration(planned.reduce((sum, v) => sum + minutesOf(v), 0));
    return planned.length === 1 ? t("my.dayTotalOne", { time }) : t("my.dayTotal", { count: planned.length, time });
  };
}

/**
 * Monday to Sunday in one row, like a calendar app's week: weekday letters
 * over the dates, today's date on the accent, a dot under days with visits.
 * With `linkDays`, a day with visits jumps to its list further down.
 */
export function WeekStrip({
  monday,
  today,
  visits,
  timeZone,
  linkDays = false,
}: {
  monday: string;
  today: string;
  visits: MyVisit[];
  timeZone: string;
  linkDays?: boolean;
}) {
  const { t, lang } = useI18n();
  const total = useVisitTotal();
  return (
    <ol className="m-0 grid list-none grid-cols-7 p-0">
      {Array.from({ length: 7 }, (_, i) => addDays(monday, i)).map((d) => {
        const on = visits.filter((v) => v.status === "planned" && localDate(v.startsAt, timeZone) === d);
        const tile = dayTile(d, lang);
        const isToday = d === today;
        const past = d < today;
        const inner = (
          <>
            <span aria-hidden="true" className="text-[11px] font-medium text-muted">
              {tile.weekday}
            </span>
            <span
              aria-hidden="true"
              className={cn(
                "grid size-9 place-items-center rounded-full text-[17px] tabular",
                isToday ? "bg-accent-solid font-semibold text-accent-fg" : past ? "text-muted" : "font-medium text-text",
              )}
            >
              {tile.day}
            </span>
            <span aria-hidden="true" className={cn("size-[5px] rounded-full", on.length ? (past ? "bg-muted" : "bg-accent") : "bg-transparent")} />
            <span className="sr-only">{`${formatDayLong(d, lang)}: ${on.length ? total(on) : t("my.dayOff")}`}</span>
          </>
        );
        const box = "flex flex-col items-center gap-1 rounded-xl py-1.5 no-underline";
        return (
          <li key={d}>
            {linkDays && on.length ? (
              <a href={`#my-${d}-day`} className={cn(box, "transition-colors hover:bg-fill")}>
                {inner}
              </a>
            ) : (
              <span className={box}>{inner}</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/**
 * One day of the cleaner's plan as a grouped list: the day and its total
 * over the visits, each with its times, customer and address.
 */
export function MyDay({
  day,
  visits,
  timeZone,
  today,
  headingId,
  level = 3,
}: {
  day: string;
  visits: MyVisit[];
  timeZone: string;
  today: string;
  headingId: string;
  level?: 2 | 3;
}) {
  const { t, lang } = useI18n();
  const total = useVisitTotal();
  const Heading = level === 2 ? "h2" : "h3";
  return (
    <section aria-labelledby={headingId} id={`${headingId}-day`} className="flex scroll-mt-4 flex-col gap-1.5">
      <div className="flex items-baseline gap-3 px-1">
        <Heading id={headingId} className="m-0 flex-1 text-[13px] font-semibold text-muted first-letter:uppercase">
          {formatDayLong(day, lang)}
          {day === today ? <span className="text-accent">{` · ${t("week.today")}`}</span> : null}
        </Heading>
        <span className="text-[13px] text-muted tabular">{total(visits)}</span>
      </div>
      <Group>
        <ul className="m-0 list-none p-0">
          {visits.map((v) => {
            const cancelled = v.status === "cancelled";
            return (
              <li
                key={v.id}
                className="relative flex min-h-[60px] items-center gap-3 px-4 py-2.5 [&+&]:before:absolute [&+&]:before:top-0 [&+&]:before:right-0 [&+&]:before:left-[76px] [&+&]:before:h-px [&+&]:before:bg-line-soft"
              >
                <span className={cn("w-12 shrink-0 leading-tight tabular", cancelled && "text-muted line-through")}>
                  <span className="block text-[15px] font-semibold">{formatClock(v.startsAt, timeZone)}</span>
                  <span className="block text-[13px] text-muted">{formatClock(v.endsAt, timeZone)}</span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cn("block truncate text-[15px] font-medium", cancelled && "text-muted")}>{v.customerName}</span>
                  <span className="block truncate text-[13px] text-muted">{v.address}</span>
                </span>
                {cancelled ? <Chip>{t("my.cancelled")}</Chip> : null}
                {!cancelled && v.checkedOutAt ? (
                  <span className="shrink-0">
                    <CheckCircle2 className="size-5 text-success" aria-hidden="true" />
                    <span className="sr-only">{t("my.stateDone")}</span>
                  </span>
                ) : null}
              </li>
            );
          })}
        </ul>
      </Group>
    </section>
  );
}
