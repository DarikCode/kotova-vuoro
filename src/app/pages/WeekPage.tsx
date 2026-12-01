import { CalendarPlus, ChevronLeft, ChevronRight, Repeat } from "lucide-react";
import { useMemo } from "react";
import { Link, useSearchParams } from "react-router";
import { useMembers } from "@/app/data";
import { useReadySession } from "@/app/session";
import { useAreas } from "@/app/setupData";
import { useGenerateVisits, useWeekVisits, type Visit } from "@/app/visits";
import { showToast } from "@/components/Toast";
import { Avatar } from "@/components/ui/avatar";
import { Chip } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Group, LargeTitle } from "@/components/ui/card";
import { errorText, formatDuration, type Lang } from "@/i18n";
import { useI18n } from "@/i18n/useI18n";
import { addDays, formatClock, formatDate, formatDayLong, isoWeek, localDate } from "@/lib/datetime";
import { errorCode } from "@/lib/errors";
import { mondayOf } from "@/lib/recurrence";
import { canPlan } from "@/lib/roles";
import { cn } from "@/lib/utils";

const isDate = (v: string | null): v is string => v !== null && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

/** "30.11.–6.12.2026" / "30 Nov – 6 Dec 2026" */
function weekRange(monday: string, lang: Lang): string {
  const sunday = addDays(monday, 6);
  if (lang === "fi") {
    const [, m, d] = monday.split("-").map(Number);
    return `${d}.${m}.–${formatDate(sunday, lang)}`;
  }
  return `${formatDate(monday, lang).replace(/ \d{4}$/, "")} – ${formatDate(sunday, lang)}`;
}

/**
 * The week plan: every visit from Monday to Sunday, day by day. Visits come
 * from the customers' agreements; Phase 1's next step turns this into the
 * board where cleaners are assigned and the week is published.
 */
export function WeekPage() {
  const { t, lang } = useI18n();
  const s = useReadySession();
  const { company } = s.current;
  const planner = canPlan(s.current.roles);
  const today = localDate(new Date(), company.timeZone);
  const [params, setParams] = useSearchParams();
  const requested = params.get("w");
  const monday = mondayOf(isDate(requested) ? requested : today);
  const thisMonday = mondayOf(today);
  const visits = useWeekVisits(company.id, monday);
  const members = useMembers(company.id);
  const areas = useAreas(company.id);
  const generate = useGenerateVisits(company.id);

  const memberName = useMemo(() => new Map((members.data ?? []).map((m) => [m.userId, m.displayName])), [members.data]);
  const areaName = useMemo(() => new Map((areas.data ?? []).map((a) => [a.id, a.name])), [areas.data]);
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const list = visits.data ?? [];
  const planned = list.filter((v) => v.status === "planned");
  const minutes = planned.reduce((sum, v) => sum + v.durationMin, 0);
  const unassigned = planned.filter((v) => !v.cleanerId).length;

  const goTo = (m: string) => setParams(m === thisMonday ? {} : { w: m });

  function runGenerate() {
    generate.mutate(undefined, {
      onSuccess: (count) => showToast(count > 0 ? t("week.generated", { count }) : t("week.generatedNone")),
      onError: (e) => showToast(errorText(t, errorCode(e)), "error"),
    });
  }

  return (
    <div className="flex max-w-[960px] flex-col gap-6">
      <LargeTitle
        title={t("week.title", { week: isoWeek(monday) })}
        subtitle={<span className="tabular">{weekRange(monday, lang)}</span>}
        actions={
          <>
            <div className="flex items-center gap-1 rounded-full bg-bg p-1 shadow-group">
              <Button variant="plain" size="icon-sm" aria-label={t("week.previous")} onClick={() => goTo(addDays(monday, -7))}>
                <ChevronLeft aria-hidden="true" />
              </Button>
              <Button variant="plain" size="sm" disabled={monday === thisMonday} onClick={() => goTo(thisMonday)}>
                {t("week.thisWeek")}
              </Button>
              <Button variant="plain" size="icon-sm" aria-label={t("week.next")} onClick={() => goTo(addDays(monday, 7))}>
                <ChevronRight aria-hidden="true" />
              </Button>
            </div>
            {planner ? (
              <Button onClick={runGenerate} disabled={generate.isPending}>
                <CalendarPlus aria-hidden="true" />
                {t("week.generate")}
              </Button>
            ) : null}
          </>
        }
      />

      <Group className="grid grid-cols-3 divide-x divide-line-soft" aria-live="polite">
        <Stat label={t("week.visits")} value={visits.data ? String(planned.length) : "–"} />
        <Stat label={t("week.hours")} value={visits.data ? formatDuration(minutes) : "–"} />
        <Stat label={t("week.unassigned")} value={visits.data ? String(unassigned) : "–"} warn={unassigned > 0} />
      </Group>

      {visits.isError ? (
        <p role="alert" className="m-0 rounded-xl bg-danger-soft px-3.5 py-2.5 text-sm text-danger">
          {errorText(t, errorCode(visits.error))}
        </p>
      ) : null}

      {visits.data && list.length === 0 ? (
        <div className="flex flex-col items-start gap-3 rounded-2xl bg-bg p-5 shadow-group">
          <span className="grid size-11 place-items-center rounded-xl bg-accent-soft text-accent">
            <Repeat className="size-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="m-0 text-[17px] font-semibold">{t("week.emptyTitle")}</h2>
            <p className="m-0 mt-0.5 text-[15px] text-muted">{t("week.emptyBody")}</p>
          </div>
          <Link to="/customers" className="text-[15px] font-medium">
            {t("week.emptyAction")}
          </Link>
        </div>
      ) : null}

      {visits.isPending ? <p className="text-muted">{t("common.loading")}</p> : null}

      {visits.data && list.length > 0
        ? days.map((day) => {
            const dayVisits = list.filter((v) => v.onDate === day);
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
                          timeZone={company.timeZone}
                          area={v.areaId ? (areaName.get(v.areaId) ?? null) : null}
                          cleaner={v.cleanerId ? (memberName.get(v.cleanerId) ?? null) : null}
                        />
                      ))}
                    </ul>
                  )}
                </Group>
              </section>
            );
          })
        : null}

      <p className="m-0 px-1 text-[13px] text-muted">{t("week.nightly")}</p>
    </div>
  );
}

function Stat({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className="flex flex-col gap-0.5 px-4 py-3">
      <span className="text-[13px] text-muted">{label}</span>
      <span className={cn("text-[22px] leading-tight font-bold tracking-[-0.02em] tabular", warn && "text-warning")}>{value}</span>
    </div>
  );
}

function VisitRow({ visit: v, timeZone, area, cleaner }: { visit: Visit; timeZone: string; area: string | null; cleaner: string | null }) {
  const { t } = useI18n();
  const cancelled = v.status === "cancelled";
  return (
    <li className="relative [&+&]:before:absolute [&+&]:before:top-0 [&+&]:before:right-0 [&+&]:before:left-4 [&+&]:before:h-px [&+&]:before:bg-line-soft">
      <Link
        to={`/customers/${v.customerId}`}
        className="flex min-h-14 items-center gap-3 px-4 py-2.5 sm:gap-4 text-text no-underline transition-colors hover:bg-sidebar"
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
            <Avatar name={cleaner} size={24} />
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
