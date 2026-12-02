import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { useReadySession } from "@/app/session";
import { useMyVisits } from "@/app/visits";
import { Chip } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Group } from "@/components/ui/card";
import { formatDuration } from "@/i18n";
import { useI18n } from "@/i18n/useI18n";
import { addDays, formatClock, formatDayLong, isoWeek, localDate } from "@/lib/datetime";
import { mondayOf } from "@/lib/recurrence";
import { cn } from "@/lib/utils";

/** The cleaner's published week, day by day. */
export function MyWeekPage() {
  const { t, lang } = useI18n();
  const s = useReadySession();
  const tz = s.current.company.timeZone;
  const today = localDate(new Date(), tz);
  const [monday, setMonday] = useState(() => mondayOf(today));
  const visits = useMyVisits(s.current.company.id, monday, addDays(monday, 6));
  const list = visits.data ?? [];
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i)).filter((d) => list.some((v) => localDate(v.startsAt, tz) === d));
  const minutes = list.filter((v) => v.status === "planned").reduce((sum, v) => sum + (v.endsAt.getTime() - v.startsAt.getTime()) / 60_000, 0);

  return (
    <div className="flex flex-col gap-5">
      <header className="flex items-end gap-3 px-1">
        <div className="min-w-0 flex-1">
          <h1 className="m-0 text-[34px] leading-[1.1] font-bold tracking-[-0.025em]">{t("week.title", { week: isoWeek(monday) })}</h1>
          {visits.data ? (
            <div className="mt-1 text-[15px] text-muted tabular">
              {t("my.dayTotal", { count: list.filter((v) => v.status === "planned").length, time: formatDuration(minutes) })}
            </div>
          ) : null}
        </div>
        <div className="flex items-center gap-1 rounded-full bg-bg p-1 shadow-group">
          <Button variant="plain" size="icon" aria-label={t("week.previous")} onClick={() => setMonday(addDays(monday, -7))}>
            <ChevronLeft aria-hidden="true" />
          </Button>
          <Button variant="plain" size="icon" aria-label={t("week.next")} onClick={() => setMonday(addDays(monday, 7))}>
            <ChevronRight aria-hidden="true" />
          </Button>
        </div>
      </header>

      {visits.isPending ? <p className="px-1 text-muted">{t("common.loading")}</p> : null}
      {visits.data && list.length === 0 ? <div className="rounded-[20px] bg-bg px-4 py-4 text-[15px] text-muted shadow-group">{t("my.weekEmpty")}</div> : null}

      {days.map((day) => (
        <section key={day} aria-labelledby={`my-${day}`} className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2 px-1">
            <h2 id={`my-${day}`} className="m-0 text-[15px] font-semibold first-letter:uppercase">
              {formatDayLong(day, lang)}
            </h2>
            {day === today ? <Chip tone="accent">{t("week.today")}</Chip> : null}
          </div>
          <Group>
            <ul className="m-0 list-none p-0">
              {list
                .filter((v) => localDate(v.startsAt, tz) === day)
                .map((v) => (
                  <li
                    key={v.id}
                    className="relative flex min-h-14 items-center gap-3 px-4 py-2.5 [&+&]:before:absolute [&+&]:before:top-0 [&+&]:before:right-0 [&+&]:before:left-4 [&+&]:before:h-px [&+&]:before:bg-line-soft"
                  >
                    <span className={cn("w-[88px] shrink-0 tabular", v.status === "cancelled" && "text-muted line-through")}>
                      <span className="font-semibold">{formatClock(v.startsAt, tz)}</span>
                      <span className="text-muted">–{formatClock(v.endsAt, tz)}</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{v.customerName}</span>
                      <span className="block truncate text-[13px] text-muted">{v.address}</span>
                    </span>
                    {v.status === "cancelled" ? <Chip>{t("my.cancelled")}</Chip> : null}
                  </li>
                ))}
            </ul>
          </Group>
        </section>
      ))}
    </div>
  );
}
