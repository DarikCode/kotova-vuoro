import { CalendarCheck, ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { useReadySession } from "@/app/session";
import { useMyVisits } from "@/app/visits";
import { Button } from "@/components/ui/button";
import { MyDay, useVisitTotal, WeekStrip } from "@/app/pages/MyDayList";
import { Group } from "@/components/ui/card";
import { useI18n } from "@/i18n/useI18n";
import { addDays, formatDayShort, isoWeek, localDate } from "@/lib/datetime";
import { mondayOf } from "@/lib/recurrence";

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
  const total = useVisitTotal();

  return (
    <div className="flex flex-col gap-5">
      <header className="px-1">
        <div className="flex items-center gap-3">
          <h1 className="m-0 flex-1 text-[34px] leading-[1.1] font-bold tracking-[-0.025em]">{t("week.title", { week: isoWeek(monday) })}</h1>
          <Button variant="plain" size="icon" aria-label={t("week.previous")} onClick={() => setMonday(addDays(monday, -7))}>
            <ChevronLeft aria-hidden="true" />
          </Button>
          <Button variant="plain" size="icon" aria-label={t("week.next")} onClick={() => setMonday(addDays(monday, 7))}>
            <ChevronRight aria-hidden="true" />
          </Button>
        </div>
        <p className="m-0 mt-1 text-[15px] text-muted tabular">
          {t("my.weekRange", { from: formatDayShort(monday, lang), to: formatDayShort(addDays(monday, 6), lang) })}
          {visits.data ? <span className="whitespace-nowrap">{` · ${total(list)}`}</span> : null}
        </p>
      </header>

      <WeekStrip monday={monday} today={today} visits={list} timeZone={tz} linkDays />

      {visits.isPending ? <p className="px-1 text-muted">{t("common.loading")}</p> : null}
      {visits.data && list.length === 0 ? (
        <Group className="px-4 py-4 text-[15px] text-muted">
          <CalendarCheck className="mb-2 size-6 text-accent" aria-hidden="true" />
          {t("my.weekEmpty")}
        </Group>
      ) : null}

      {days.map((day) => (
        <MyDay
          key={day}
          day={day}
          today={today}
          timeZone={tz}
          level={2}
          headingId={`my-${day}`}
          visits={list.filter((v) => localDate(v.startsAt, tz) === day)}
        />
      ))}
    </div>
  );
}
