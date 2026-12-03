import { PersonAvatar } from "@/app/PersonAvatar";
import { ChevronRight } from "lucide-react";
import { Link } from "react-router";
import type { Visit } from "@/app/visits";
import { Chip } from "@/components/ui/badge";
import { Group } from "@/components/ui/card";
import { formatDuration } from "@/i18n";
import { useI18n } from "@/i18n/useI18n";
import { addDays, formatClock, formatDayLong } from "@/lib/datetime";
import { cn } from "@/lib/utils";

/** The week day by day, each visit linking to its customer. Works on any screen size. */
export function WeekList({
  monday,
  today,
  visits,
  timeZone,
  areaName,
  cleanerName,
}: {
  monday: string;
  today: string;
  visits: Visit[];
  timeZone: string;
  areaName: (id: string) => string | null;
  cleanerName: (id: string) => string | null;
}) {
  const { t, lang } = useI18n();
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  return (
    <>
      {days.map((day) => {
        const dayVisits = visits.filter((v) => v.onDate === day);
        const headingId = `day-${day}`;
        return (
          <section key={day} aria-labelledby={headingId} className="flex flex-col gap-2">
            <div className="flex items-center gap-2 px-1">
              <h2 id={headingId} className="m-0 text-[15px] font-semibold first-letter:uppercase">
                {formatDayLong(day, lang)}
              </h2>
              {day === today ? <Chip tone="accent">{t("week.today")}</Chip> : null}
              {dayVisits.length ? (
                <span className="ml-auto text-[13px] text-muted tabular">
                  {formatDuration(dayVisits.filter((v) => v.status === "planned").reduce((sum, v) => sum + v.durationMin, 0))}
                </span>
              ) : null}
            </div>
            <Group>
              {dayVisits.length === 0 ? (
                <div className="px-4 py-3 text-sm text-faint">{t("week.noVisits")}</div>
              ) : (
                <ul className="m-0 list-none p-0">
                  {dayVisits.map((v) => (
                    <VisitRow
                      key={v.id}
                      visit={v}
                      timeZone={timeZone}
                      area={v.areaId ? areaName(v.areaId) : null}
                      cleaner={v.cleanerId ? cleanerName(v.cleanerId) : null}
                      cleanerId={v.cleanerId}
                    />
                  ))}
                </ul>
              )}
            </Group>
          </section>
        );
      })}
    </>
  );
}

function VisitRow({
  visit: v,
  timeZone,
  area,
  cleaner,
  cleanerId,
}: {
  visit: Visit;
  timeZone: string;
  area: string | null;
  cleaner: string | null;
  cleanerId: string | null;
}) {
  const { t } = useI18n();
  const cancelled = v.status === "cancelled";
  return (
    <li className="relative [&+&]:before:absolute [&+&]:before:top-0 [&+&]:before:right-0 [&+&]:before:left-4 [&+&]:before:h-px [&+&]:before:bg-line-soft">
      <Link
        to={`/customers/${v.customerId}`}
        className="flex min-h-14 items-center gap-3 px-4 py-2.5 text-text no-underline transition-colors hover:bg-sidebar sm:gap-4"
      >
        <span className={cn("w-12 shrink-0 text-[15px] tabular sm:w-[104px]", cancelled && "text-muted line-through")}>
          <span className="font-semibold">{formatClock(v.startsAt, timeZone)}</span>
          <span className="hidden text-muted sm:inline">–{formatClock(v.endsAt, timeZone)}</span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{v.customerName}</span>
          <span className="block truncate text-[13px] text-muted">{[v.address, area].filter(Boolean).join(" · ")}</span>
        </span>
        {cancelled ? <Chip>{t("week.cancelled")}</Chip> : v.detached ? <Chip>{t("week.moved")}</Chip> : null}
        {cleaner ? (
          <span className="hidden items-center gap-2 text-sm sm:inline-flex">
            <PersonAvatar userId={cleanerId} name={cleaner} size={24} />
            <span className="max-w-[140px] truncate">{cleaner}</span>
          </span>
        ) : cancelled ? null : (
          <Chip tone="warning">{t("week.noCleaner")}</Chip>
        )}
        <ChevronRight className="size-4 shrink-0 text-faint" aria-hidden="true" />
      </Link>
    </li>
  );
}
