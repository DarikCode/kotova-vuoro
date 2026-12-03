import type { MyVisit } from "@/app/visits";
import { Chip } from "@/components/ui/badge";
import { formatDuration } from "@/i18n";
import { useI18n } from "@/i18n/useI18n";
import { addDays, dayTile, formatClock, formatDayLong, localDate } from "@/lib/datetime";
import { cn } from "@/lib/utils";

const minutesOf = (v: MyVisit) => (v.endsAt.getTime() - v.startsAt.getTime()) / 60_000;

/**
 * Monday to Sunday as calendar tiles: today is the black one, past days
 * are flat and grey, and dots count the visits on a day. With `linkDays`, a day with
 * visits jumps to its list further down the page.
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
  return (
    <ol className="m-0 grid list-none grid-cols-7 gap-1.5 p-0">
      {Array.from({ length: 7 }, (_, i) => addDays(monday, i)).map((d) => {
        const on = visits.filter((v) => v.status === "planned" && localDate(v.startsAt, timeZone) === d);
        const n = on.length;
        const tile = dayTile(d, lang);
        const isToday = d === today;
        const past = d < today;
        const box = cn(
          "flex h-[72px] flex-col items-center justify-center gap-1 rounded-2xl no-underline transition-colors",
          isToday ? "bg-accent-solid text-accent-fg shadow-button" : past ? "bg-bg/55 text-muted" : "bg-bg text-text shadow-group",
          linkDays && n && !isToday && "hover:bg-fill",
        );
        const label = `${formatDayLong(d, lang)}: ${n ? t("my.dayTotal", { count: n, time: formatDuration(on.reduce((s, v) => s + minutesOf(v), 0)) }) : t("my.dayOff")}`;
        const inner = (
          <>
            <span aria-hidden="true" className={cn("text-[11px] font-semibold", isToday ? "text-accent-fg" : "text-muted")}>
              {tile.weekday}
            </span>
            <span aria-hidden="true" className="text-[18px] leading-none font-bold tabular">
              {tile.day}
            </span>
            <span aria-hidden="true" className="flex h-1.5 gap-0.5">
              {Array.from({ length: Math.min(n, 3) }, (_, k) => (
                <span key={k} className={cn("size-1.5 rounded-full", isToday ? "bg-orange" : "bg-accent")} />
              ))}
            </span>
            <span className="sr-only">{label}</span>
          </>
        );
        return (
          <li key={d}>
            {linkDays && n ? (
              <a href={`#my-${d}-day`} className={box}>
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
 * One day of the cleaner's plan: a calendar tile on the left and the day's
 * visits as a white card beside it. Used under "coming days" and on the
 * week page.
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
  const Heading = level === 2 ? "h2" : "h3";
  const tile = dayTile(day, lang);
  const isToday = day === today;
  return (
    <section aria-labelledby={headingId} className="flex scroll-mt-6 gap-3" id={`${headingId}-day`}>
      <div
        aria-hidden="true"
        className={cn(
          "flex h-[64px] w-[52px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-2xl",
          isToday ? "bg-accent-solid text-accent-fg" : "bg-bg text-text shadow-group",
        )}
      >
        <span className={cn("text-[11px] font-semibold", isToday ? "text-accent-fg" : "text-muted")}>{tile.weekday}</span>
        <span className="text-[20px] leading-none font-bold tabular">{tile.day}</span>
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <Heading id={headingId} className="sr-only">
          {isToday ? `${t("week.today")}, ` : ""}
          {formatDayLong(day, lang)}
        </Heading>
        <ul className="m-0 list-none overflow-hidden rounded-[22px] bg-bg p-0 shadow-group">
          {visits.map((v) => {
            const cancelled = v.status === "cancelled";
            return (
              <li
                key={v.id}
                className="relative flex min-h-[64px] items-center gap-3 px-4 py-3 [&+&]:before:absolute [&+&]:before:top-0 [&+&]:before:right-4 [&+&]:before:left-4 [&+&]:before:h-px [&+&]:before:bg-line-soft"
              >
                <span className="min-w-0 flex-1">
                  <span className={cn("block truncate text-[16px] font-semibold", cancelled && "text-muted line-through")}>{v.customerName}</span>
                  <span className="mt-0.5 block truncate text-[13px] text-muted tabular">
                    {`${formatClock(v.startsAt, timeZone)}–${formatClock(v.endsAt, timeZone)} · ${v.address}`}
                  </span>
                </span>
                {cancelled ? (
                  <Chip>{t("my.cancelled")}</Chip>
                ) : v.checkedOutAt ? (
                  <span className="shrink-0 rounded-full bg-success-soft px-2.5 py-1 text-[12px] font-semibold text-success">{t("my.stateDone")}</span>
                ) : (
                  <span className="shrink-0 rounded-full bg-fill px-2.5 py-1 text-[12px] font-semibold text-text tabular">{formatDuration(minutesOf(v))}</span>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
