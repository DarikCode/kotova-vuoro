import { CalendarCheck, ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { useReadySession } from "@/app/session";
import { useMyVisits } from "@/app/visits";
import { Button } from "@/components/ui/button";
import { MyDay, WeekStrip } from "@/app/pages/MyDayList";
import { formatDuration } from "@/i18n";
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
  const minutes = list.filter((v) => v.status === "planned").reduce((sum, v) => sum + (v.endsAt.getTime() - v.startsAt.getTime()) / 60_000, 0);

  return (
    <div className="flex flex-col gap-6">
      <header className="flex items-center gap-3 px-1">
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-semibold text-muted tabular">
            {t("my.weekRange", { from: formatDayShort(monday, lang), to: formatDayShort(addDays(monday, 6), lang) })}
          </div>
          <h1 className="m-0 mt-0.5 text-[30px] leading-[1.15] font-bold tracking-[-0.025em]">{t("week.title", { week: isoWeek(monday) })}</h1>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="gray" size="icon" className="size-11 bg-bg shadow-group hover:bg-fill" aria-label={t("week.previous")} onClick={() => setMonday(addDays(monday, -7))}>
            <ChevronLeft aria-hidden="true" />
          </Button>
          <Button variant="gray" size="icon" className="size-11 bg-bg shadow-group hover:bg-fill" aria-label={t("week.next")} onClick={() => setMonday(addDays(monday, 7))}>
            <ChevronRight aria-hidden="true" />
          </Button>
        </div>
      </header>

      <section aria-label={t("week.title", { week: isoWeek(monday) })} className="flex flex-col gap-3">
        <WeekStrip monday={monday} today={today} visits={list} timeZone={tz} linkDays />
        {visits.data ? (
          <div className="px-1 text-[14px] font-medium text-muted tabular">
            {t("my.dayTotal", { count: list.filter((v) => v.status === "planned").length, time: formatDuration(minutes) })}
          </div>
        ) : null}
      </section>

      {visits.isPending ? <p className="px-1 text-muted">{t("common.loading")}</p> : null}
      {visits.data && list.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-[24px] bg-bg px-6 py-8 text-center shadow-group">
          <span className="grid size-12 place-items-center rounded-full bg-accent-soft">
            <CalendarCheck className="size-6 text-accent" aria-hidden="true" />
          </span>
          <p className="m-0 text-[15px] text-muted">{t("my.weekEmpty")}</p>
        </div>
      ) : null}

      <div className="flex flex-col gap-3">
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
    </div>
  );
}
