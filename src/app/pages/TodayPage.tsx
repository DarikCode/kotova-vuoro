import { PersonAvatar } from "@/app/PersonAvatar";
import { Building2, CalendarDays, Check, CheckCircle2, ChevronRight, MapPin, Send, UserX, Users } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { useMembers } from "@/app/data";
import { AbsenceSheet } from "@/app/pages/AbsenceSheet";
import { AssignSheet } from "@/app/pages/week/AssignSheet";
import { planContext, type ProblemLookups } from "@/app/pages/week/plan";
import { useReadySession } from "@/app/session";
import { useAreas, useCustomers, useSkills, useTravelTimes } from "@/app/setupData";
import { inWeek, useAbsences, useCleaners, useEndAbsence, useOffers, useWeekVisits, type Offer, type Visit } from "@/app/visits";
import { showToast } from "@/components/Toast";
import { Chip } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Group, LargeTitle, SectionHeader } from "@/components/ui/card";
import { errorText } from "@/i18n";
import { useI18n } from "@/i18n/useI18n";
import { addDays, formatClock, formatDayLong, formatDayShort, isoWeek, localDate } from "@/lib/datetime";
import { errorCode } from "@/lib/errors";
import { offerRound } from "@/lib/offers";
import { mondayOf } from "@/lib/recurrence";
import { canPlan } from "@/lib/roles";
import { cn } from "@/lib/utils";

interface Step {
  icon: LucideIcon;
  title: string;
  detail: string | null;
  done: boolean;
  to: string | null;
}

/**
 * The dispatcher's home: what needs a cleaner today and tomorrow, who is
 * working and who is away. The setup checklist stays until setup is done.
 */
export function TodayPage() {
  const { t, lang } = useI18n();
  const s = useReadySession();
  const { company } = s.current;
  const planner = canPlan(s.current.roles);
  const now = new Date();
  const today = localDate(now, company.timeZone);
  const tomorrow = addDays(today, 1);
  const monday = mondayOf(today);

  const members = useMembers(company.id);
  const areas = useAreas(company.id);
  const skills = useSkills(company.id);
  const customers = useCustomers(company.id);
  const travel = useTravelTimes(company.id);
  const cleaners = useCleaners(company.id);
  const visits = useWeekVisits(company.id, monday, true);
  const absences = useAbsences(company.id, addDays(monday, -1), addDays(today, 7), true);
  const endAbsence = useEndAbsence(company.id);
  const offers = useOffers(company.id);
  const [openId, setOpenId] = useState<string | null>(null);
  const [reporting, setReporting] = useState(false);

  const all = useMemo(() => visits.data ?? [], [visits.data]);
  const memberName = useMemo(() => new Map((members.data ?? []).map((m) => [m.userId, m.displayName])), [members.data]);
  const areaName = useMemo(() => new Map((areas.data ?? []).map((a) => [a.id, a.name])), [areas.data]);
  const ctx = useMemo(() => planContext(all, cleaners.data ?? [], travel.data, absences.data ?? []), [all, cleaners.data, travel.data, absences.data]);
  const lookups: ProblemLookups = useMemo(
    () => ({ visitById: new Map(all.map((v) => [v.id, v])), skillName: new Map((skills.data ?? []).map((k) => [k.id, k.name])), timeZone: company.timeZone }),
    [all, skills.data, company.timeZone],
  );

  const uncovered = all.filter((v) => v.status === "planned" && !v.cleanerId && (v.onDate === today || v.onDate === tomorrow));
  const todays = all.filter((v) => v.status === "planned" && v.cleanerId && v.onDate === today);
  const working = [...new Set(todays.map((v) => v.cleanerId!))]
    .map((id) => ({ id, name: memberName.get(id) ?? "?", visits: todays.filter((v) => v.cleanerId === id) }))
    .sort((a, b) => a.visits[0]!.startsAt.getTime() - b.visits[0]!.startsAt.getTime());
  const away = (absences.data ?? []).filter((a) => a.endsOn >= today);
  const open = openId ? all.find((v) => v.id === openId) : undefined;
  const offersFor = (visitId: string): Offer[] => (offers.data ?? []).filter((o) => o.visitId === visitId);

  const activeCustomers = (customers.data ?? []).filter((c) => !c.archivedAt).length;
  const people = members.data?.length ?? 0;
  const weekCount = inWeek(all, monday).filter((v) => v.status === "planned").length;
  const steps: Step[] = [
    { icon: Building2, title: t("today.stepCompany"), detail: t("today.stepCompanyDone", { name: company.name, zone: company.timeZone }), done: true, to: "/settings" },
    {
      icon: Users,
      title: t("today.stepTeam"),
      detail: members.data ? (people === 1 ? t("today.stepTeamDoneOne") : t("today.stepTeamDone", { count: people })) : null,
      done: people > 1,
      to: "/people",
    },
    {
      icon: MapPin,
      title: t("today.stepAreas"),
      detail: areas.data && skills.data ? t("today.stepAreasDone", { areas: areas.data.length, skills: skills.data.length }) : null,
      done: (areas.data?.length ?? 0) > 0 && (skills.data?.length ?? 0) > 0,
      to: "/settings?tab=areas",
    },
    { icon: Building2, title: t("today.stepCustomers"), detail: customers.data ? t("today.stepCustomersDone", { count: activeCustomers }) : null, done: activeCustomers > 0, to: "/customers" },
    { icon: CalendarDays, title: t("today.stepSchedule"), detail: visits.data ? t("today.stepScheduleDone", { count: weekCount }) : null, done: weekCount > 0, to: "/week" },
  ];
  const setupDone = members.data && customers.data && visits.data ? steps.every((x) => x.done) : true;

  function backAtWork(id: string, name: string) {
    endAbsence.mutate(
      { id, lastDay: addDays(today, -1) },
      { onSuccess: () => showToast(t("today.backToast", { name })), onError: (e) => showToast(errorText(t, errorCode(e)), "error") },
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <LargeTitle
        title={t("today.title")}
        subtitle={
          <>
            {t("today.subtitle", { day: formatDayLong(today, lang), week: isoWeek(today) })} · <span className="tabular">{formatClock(now, company.timeZone)}</span>
          </>
        }
        actions={
          planner ? (
            <Button variant="gray" onClick={() => setReporting(true)}>
              <UserX aria-hidden="true" />
              {t("today.reportAbsence")}
            </Button>
          ) : null
        }
      />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-6">
          <section aria-labelledby="coverage-h" className="flex flex-col gap-2">
            <div className="flex items-baseline gap-2 px-1">
              <SectionHeader id="coverage-h" className="px-0">
                {t("today.coverage")}
              </SectionHeader>
              {uncovered.length ? <Chip tone="warning">{uncovered.length}</Chip> : null}
            </div>
            {visits.isPending ? (
              <Group className="px-4 py-3 text-muted">{t("common.loading")}</Group>
            ) : uncovered.length === 0 ? (
              <Group className="flex items-center gap-3 px-4 py-3.5">
                <CheckCircle2 className="size-5 shrink-0 text-accent" aria-hidden="true" />
                <span className="text-[15px]">{t("today.allCovered")}</span>
              </Group>
            ) : (
              <Group>
                <ul className="m-0 list-none p-0">
                  {uncovered.map((v) => (
                    <UncoveredRow
                      key={v.id}
                      visit={v}
                      day={v.onDate === today ? t("today.today") : t("today.tomorrow")}
                      area={v.areaId ? (areaName.get(v.areaId) ?? null) : null}
                      was={v.previousCleanerId ? (memberName.get(v.previousCleanerId) ?? null) : null}
                      offers={offersFor(v.id)}
                      timeZone={company.timeZone}
                      onFind={planner ? () => setOpenId(v.id) : null}
                    />
                  ))}
                </ul>
              </Group>
            )}
            <p className="m-0 px-1 text-[13px] text-muted">{t("today.coverageLead")}</p>
          </section>

          <section aria-labelledby="working-h" className="flex flex-col gap-2">
            <SectionHeader id="working-h">{t("today.working")}</SectionHeader>
            <Group>
              {working.length === 0 ? (
                <div className="px-4 py-3 text-sm text-muted">{t("today.nobodyWorking")}</div>
              ) : (
                <ul className="m-0 list-none p-0">
                  {working.map((w) => (
                    <li
                      key={w.id}
                      className="relative flex items-start gap-3 px-4 py-3 [&+&]:before:absolute [&+&]:before:top-0 [&+&]:before:right-0 [&+&]:before:left-4 [&+&]:before:h-px [&+&]:before:bg-line-soft"
                    >
                      <PersonAvatar userId={w.id} name={w.name} size={32} />
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold">{w.name}</div>
                        <div className="text-[13px] text-muted tabular">
                          {t("today.workingRow", {
                            count: w.visits.length,
                            from: formatClock(w.visits[0]!.startsAt, company.timeZone),
                            to: formatClock(w.visits[w.visits.length - 1]!.endsAt, company.timeZone),
                          })}
                        </div>
                        <ul className="m-0 mt-1.5 flex list-none flex-wrap gap-1.5 p-0">
                          {w.visits.map((v) => (
                            <li
                              key={v.id}
                              className={cn(
                                "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs",
                                v.checkedOutAt ? "bg-fill text-muted" : v.checkedInAt ? "bg-accent-soft text-text" : "bg-fill",
                              )}
                            >
                              {v.checkedOutAt ? <Check className="size-3" aria-hidden="true" /> : null}
                              {v.checkedInAt && !v.checkedOutAt ? <span className="size-1.5 rounded-full bg-accent-solid" aria-hidden="true" /> : null}
                              <span className="font-semibold tabular">{formatClock(v.startsAt, company.timeZone)}</span> {v.customerName}
                              {v.checkedOutAt ? <span className="sr-only">{`, ${t("today.done")}`}</span> : v.checkedInAt ? <span className="sr-only">{`, ${t("today.inProgress")}`}</span> : null}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Group>
          </section>
        </div>

        <aside className="flex flex-col gap-6">
          <section aria-labelledby="away-h" className="flex flex-col gap-2">
            <SectionHeader id="away-h">{t("today.away")}</SectionHeader>
            <Group>
              {away.length === 0 ? (
                <div className="px-4 py-3 text-sm text-muted">{t("today.noneAway")}</div>
              ) : (
                <ul className="m-0 list-none p-0">
                  {away.map((a) => {
                    const name = memberName.get(a.userId) ?? "?";
                    return (
                      <li
                        key={a.id}
                        className="relative flex items-center gap-3 px-4 py-2.5 [&+&]:before:absolute [&+&]:before:top-0 [&+&]:before:right-0 [&+&]:before:left-4 [&+&]:before:h-px [&+&]:before:bg-line-soft"
                      >
                        <PersonAvatar userId={a.userId} name={name} size={28} />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[15px] font-medium">{name}</div>
                          <div className="text-[13px] text-muted tabular">
                            {a.startsOn === a.endsOn ? formatDayShort(a.startsOn, lang) : `${formatDayShort(a.startsOn, lang)} – ${formatDayShort(a.endsOn, lang)}`}
                          </div>
                        </div>
                        {planner && a.startsOn <= today ? (
                          <Button variant="plain" size="sm" disabled={endAbsence.isPending} onClick={() => backAtWork(a.id, name)} aria-label={t("today.backAtWorkFor", { name })}>
                            {t("today.backAtWork")}
                          </Button>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              )}
            </Group>
          </section>

          {!setupDone ? <SetupChecklist steps={steps} /> : null}
        </aside>
      </div>

      {open ? (
        <AssignSheet
          visit={open}
          companyId={company.id}
          ctx={ctx}
          cleaners={cleaners.data ?? []}
          lookups={lookups}
          areaName={open.areaId ? (areaName.get(open.areaId) ?? null) : null}
          publishNow
          offers={offersFor(open.id)}
          onClose={() => setOpenId(null)}
        />
      ) : null}
      {reporting ? <AbsenceSheet onClose={() => setReporting(false)} /> : null}
    </div>
  );
}

function UncoveredRow({
  visit: v,
  day,
  area,
  was,
  offers,
  timeZone,
  onFind,
}: {
  visit: Visit;
  day: string;
  area: string | null;
  was: string | null;
  offers: Offer[];
  timeZone: string;
  onFind: (() => void) | null;
}) {
  const { t } = useI18n();
  const round = offerRound(offers, new Date());
  return (
    <li className="relative flex min-h-16 items-center gap-3 px-4 py-2.5 [&+&]:before:absolute [&+&]:before:top-0 [&+&]:before:right-0 [&+&]:before:left-4 [&+&]:before:h-px [&+&]:before:bg-line-soft sm:gap-4">
      <span className="w-[76px] shrink-0">
        <span className="block text-[13px] text-muted">{day}</span>
        <span className="block text-[15px] font-semibold tabular">{formatClock(v.startsAt, timeZone)}</span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{v.customerName}</span>
        <span className="block truncate text-[13px] text-muted">{[v.address, area, was ? t("today.wasWith", { name: was }) : null].filter(Boolean).join(" · ")}</span>
        {round ? (
          <span className={cn("mt-0.5 flex items-center gap-1 text-[13px] font-medium", round.open ? "text-accent" : "text-warning")}>
            <Send className="size-3.5" aria-hidden="true" />
            {round.open ? t("offer.waiting", { count: round.open, min: round.minutesLeft }) : round.allSaidNo ? t("offer.nobody") : null}
          </span>
        ) : null}
      </span>
      {onFind ? (
        <Button size="sm" onClick={onFind} aria-label={t("today.findCleanerFor", { name: v.customerName })}>
          {t("today.findCleaner")}
        </Button>
      ) : null}
    </li>
  );
}

function SetupChecklist({ steps }: { steps: Step[] }) {
  const { t } = useI18n();
  return (
    <section aria-labelledby="setup-h" className="flex flex-col gap-2">
      <SectionHeader id="setup-h">{t("today.setupTitle")}</SectionHeader>
      <Group>
        {steps.map((step) => {
          const body = (
            <>
              <span className={cn("grid size-8 shrink-0 place-items-center rounded-full", step.done ? "bg-accent-solid text-accent-fg" : "bg-fill text-muted")}>
                {step.done ? <Check className="size-4" strokeWidth={2.6} aria-hidden="true" /> : <step.icon className="size-4" aria-hidden="true" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold">{step.title}</span>
                {step.detail ? <span className="block truncate text-[13px] text-muted">{step.detail}</span> : null}
              </span>
              {step.to ? <ChevronRight className="size-4 text-faint" aria-hidden="true" /> : null}
            </>
          );
          const row =
            "relative flex min-h-[56px] items-center gap-3 px-4 py-2.5 text-text no-underline [&+&]:before:absolute [&+&]:before:top-0 [&+&]:before:right-0 [&+&]:before:left-15 [&+&]:before:h-px [&+&]:before:bg-line-soft";
          return step.to ? (
            <Link key={step.title} to={step.to} className={cn(row, "hover:bg-sidebar")}>
              {body}
            </Link>
          ) : (
            <div key={step.title} className={row}>
              {body}
            </div>
          );
        })}
      </Group>
      <p className="m-0 px-1 text-[13px] text-muted">{t("today.setupLead")}</p>
    </section>
  );
}

