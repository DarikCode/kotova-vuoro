import { Building2, CalendarDays, Check, ChevronRight, MapPin, Users } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Link } from "react-router";
import { useMembers } from "@/app/data";
import { useReadySession } from "@/app/session";
import { useAreas, useCustomers, useSkills } from "@/app/setupData";
import { inWeek, useWeekVisits } from "@/app/visits";
import { Chip } from "@/components/ui/badge";
import { Group, LargeTitle, SectionHeader } from "@/components/ui/card";
import { useI18n } from "@/i18n/useI18n";
import { formatClock, formatDayLong, isoWeek, localDate } from "@/lib/datetime";
import { mondayOf } from "@/lib/recurrence";
import { cn } from "@/lib/utils";

interface Step {
  icon: LucideIcon;
  title: string;
  detail: string | null;
  done: boolean;
  to: string | null;
  phase?: number;
}

/**
 * The dispatcher's home. Until Phase 1 brings the schedule board, it is a
 * setup checklist that shows how far the company has come.
 */
export function TodayPage() {
  const { t, lang } = useI18n();
  const s = useReadySession();
  const { company } = s.current;
  const members = useMembers(company.id);
  const areas = useAreas(company.id);
  const skills = useSkills(company.id);
  const customers = useCustomers(company.id);
  const activeCustomers = (customers.data ?? []).filter((c) => !c.archivedAt).length;
  const now = new Date();
  const today = localDate(now, company.timeZone);
  const people = members.data?.length ?? 0;
  const week = useWeekVisits(company.id, mondayOf(today));
  const weekCount = inWeek(week.data ?? [], mondayOf(today)).filter((v) => v.status === "planned").length;

  const steps: Step[] = [
    {
      icon: Building2,
      title: t("today.stepCompany"),
      detail: t("today.stepCompanyDone", { name: company.name, zone: company.timeZone }),
      done: true,
      to: "/settings",
    },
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
    {
      icon: Building2,
      title: t("today.stepCustomers"),
      detail: customers.data ? t("today.stepCustomersDone", { count: activeCustomers }) : null,
      done: activeCustomers > 0,
      to: "/customers",
    },
    {
      icon: CalendarDays,
      title: t("today.stepSchedule"),
      detail: week.data ? t("today.stepScheduleDone", { count: weekCount }) : null,
      done: weekCount > 0,
      to: "/week",
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <LargeTitle
        title={t("today.title")}
        subtitle={
          <>
            {t("today.subtitle", { day: formatDayLong(today, lang), week: isoWeek(today) })} ·{" "}
            <span className="tabular">{formatClock(now, company.timeZone)}</span>
          </>
        }
      />
      <section aria-labelledby="setup-h" className="flex max-w-[720px] flex-col gap-2">
        <SectionHeader id="setup-h">{t("today.setupTitle")}</SectionHeader>
        <Group>
          {steps.map((step) => {
            const body = (
              <>
                <span
                  className={cn(
                    "grid size-9 shrink-0 place-items-center rounded-full",
                    step.done ? "bg-accent text-accent-fg" : "bg-fill text-muted",
                  )}
                >
                  {step.done ? <Check className="size-[18px]" strokeWidth={2.6} aria-hidden="true" /> : <step.icon className="size-[18px]" aria-hidden="true" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{step.title}</span>
                  {step.detail ? <span className="block truncate text-[13px] text-muted">{step.detail}</span> : null}
                </span>
                {step.phase ? <Chip>{t("today.phase", { phase: step.phase })}</Chip> : null}
                {step.to ? <ChevronRight className="size-4 text-faint" aria-hidden="true" /> : null}
              </>
            );
            const row =
              "relative flex min-h-[60px] items-center gap-3 px-4 py-2.5 text-text no-underline [&+&]:before:absolute [&+&]:before:top-0 [&+&]:before:right-0 [&+&]:before:left-16 [&+&]:before:h-px [&+&]:before:bg-line-soft";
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
    </div>
  );
}
