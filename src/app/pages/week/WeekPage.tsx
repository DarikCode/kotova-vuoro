import { CalendarPlus, ChevronLeft, ChevronRight, Repeat, Send } from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { useMembers } from "@/app/data";
import { AssignSheet } from "@/app/pages/week/AssignSheet";
import { planContext, type ProblemLookups } from "@/app/pages/week/plan";
import { WeekBoard, type BoardRow } from "@/app/pages/week/WeekBoard";
import { WeekList } from "@/app/pages/week/WeekList";
import { useReadySession } from "@/app/session";
import { useAreas, useSkills, useTravelTimes } from "@/app/setupData";
import { inWeek, useAbsences, useCleaners, useGenerateVisits, usePublishWeek, useWeekVisits } from "@/app/visits";
import { showToast } from "@/components/Toast";
import { Button } from "@/components/ui/button";
import { Group, LargeTitle } from "@/components/ui/card";
import { Segmented } from "@/components/ui/field";
import { ConfirmDialog } from "@/components/ui/sheet";
import { errorText, formatDuration, type Lang } from "@/i18n";
import { useI18n } from "@/i18n/useI18n";
import { addDays, formatDate, isoWeek, localDate } from "@/lib/datetime";
import { errorCode } from "@/lib/errors";
import { MAX_PLAN_WEEKS, mondayOf, weeksToCover } from "@/lib/recurrence";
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
 * The week plan. On the board, planners give visits to cleaners (the rules
 * say who fits) and publish the week to the cleaners' phones. The list shows
 * the same week day by day.
 */
export function WeekPage() {
  const { t, lang } = useI18n();
  const s = useReadySession();
  const { company } = s.current;
  const planner = canPlan(s.current.roles);
  const today = localDate(new Date(), company.timeZone);
  const [params, setParams] = useSearchParams();
  const requested = params.get("w");
  const view = params.get("view") === "list" ? "list" : "board";
  const monday = mondayOf(isDate(requested) ? requested : today);
  const thisMonday = mondayOf(today);
  const weekNo = isoWeek(monday);
  // "Create visits" fills every week from today up to the one on screen.
  const weeksToFill = weeksToCover(today, monday);

  const visits = useWeekVisits(company.id, monday);
  const cleaners = useCleaners(company.id);
  const members = useMembers(company.id);
  const areas = useAreas(company.id);
  const skills = useSkills(company.id);
  const travel = useTravelTimes(company.id);
  const absences = useAbsences(company.id, addDays(monday, -1), addDays(monday, 7));
  const generate = useGenerateVisits(company.id);
  const publish = usePublishWeek(company.id);
  const [openId, setOpenId] = useState<string | null>(null);
  const [confirmPublish, setConfirmPublish] = useState(false);

  const memberName = useMemo(() => new Map((members.data ?? []).map((m) => [m.userId, m.displayName])), [members.data]);
  const areaName = useMemo(() => new Map((areas.data ?? []).map((a) => [a.id, a.name])), [areas.data]);
  const all = useMemo(() => visits.data ?? [], [visits.data]);
  const week = useMemo(() => inWeek(all, monday), [all, monday]);
  const ctx = useMemo(
    () => planContext(all, cleaners.data ?? [], travel.data, absences.data ?? []),
    [all, cleaners.data, travel.data, absences.data],
  );
  const lookups: ProblemLookups = useMemo(
    () => ({
      visitById: new Map(all.map((v) => [v.id, v])),
      skillName: new Map((skills.data ?? []).map((k) => [k.id, k.name])),
      timeZone: company.timeZone,
    }),
    [all, skills.data, company.timeZone],
  );

  const planned = week.filter((v) => v.status === "planned");
  const minutes = planned.reduce((sum, v) => sum + v.durationMin, 0);
  const unassigned = planned.filter((v) => !v.cleanerId).length;
  const pending = week.filter((v) => v.publishPending).length;
  const open = openId ? all.find((v) => v.id === openId) : undefined;

  const rows: BoardRow[] = useMemo(() => {
    const list: BoardRow[] = [{ cleanerId: null, name: t("week.unassigned"), weeklyMaxMin: null }];
    for (const c of cleaners.data ?? []) list.push({ cleanerId: c.id, name: c.name, weeklyMaxMin: c.weeklyMaxMin });
    // Someone who has visits but is no longer a cleaner still gets a row, so nothing disappears.
    const known = new Set(list.map((r) => r.cleanerId));
    for (const v of week) {
      if (v.cleanerId && !known.has(v.cleanerId)) {
        known.add(v.cleanerId);
        list.push({ cleanerId: v.cleanerId, name: memberName.get(v.cleanerId) ?? "?", weeklyMaxMin: null });
      }
    }
    return list;
  }, [cleaners.data, week, memberName, t]);

  const goTo = (m: string) => {
    const next = new URLSearchParams(params);
    if (m === thisMonday) next.delete("w");
    else next.set("w", m);
    setParams(next);
  };
  const setView = (v: "board" | "list") => {
    const next = new URLSearchParams(params);
    if (v === "board") next.delete("view");
    else next.set("view", v);
    setParams(next);
  };

  function runGenerate() {
    if (weeksToFill === null) return;
    const lastWeek = isoWeek(addDays(today, weeksToFill * 7 - 1));
    generate.mutate(weeksToFill, {
      onSuccess: (count) => showToast(count > 0 ? t("week.generated", { count, week: lastWeek }) : t("week.generatedNone")),
      onError: (e) => showToast(errorText(t, errorCode(e)), "error"),
    });
  }

  function runPublish() {
    publish.mutate(monday, {
      onSuccess: (count) => {
        showToast(t("week.publishedToast", { week: weekNo, count }));
        setConfirmPublish(false);
      },
      onError: (e) => showToast(errorText(t, errorCode(e)), "error"),
    });
  }

  const loading = visits.isPending || cleaners.isPending;

  return (
    <div className={cn("flex flex-col gap-6", view === "list" && "max-w-[960px]")}>
      <LargeTitle
        title={t("week.title", { week: weekNo })}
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
            <Segmented
              label={t("week.view")}
              value={view}
              options={[
                { value: "board", label: t("week.viewBoard") },
                { value: "list", label: t("week.viewList") },
              ]}
              onChange={setView}
            />
            {planner ? (
              <>
                <Button variant="gray" onClick={runGenerate} disabled={generate.isPending || weeksToFill === null}>
                  <CalendarPlus aria-hidden="true" />
                  {t("week.generate")}
                </Button>
                <Button onClick={() => setConfirmPublish(true)} disabled={pending === 0 || publish.isPending}>
                  <Send aria-hidden="true" />
                  {pending ? t("week.publishCount", { count: pending }) : t("week.upToDate")}
                </Button>
              </>
            ) : null}
          </>
        }
      />

      <Group className="grid grid-cols-2 sm:grid-cols-4" aria-live="polite">
        <Stat label={t("week.visits")} value={visits.data ? String(planned.length) : "–"} />
        <Stat label={t("week.hours")} value={visits.data ? formatDuration(minutes) : "–"} />
        <Stat label={t("week.unassigned")} value={visits.data ? String(unassigned) : "–"} warn={unassigned > 0} />
        <Stat label={t("week.pending")} value={visits.data ? String(pending) : "–"} accent={pending > 0} />
      </Group>

      {visits.isError ? (
        <p role="alert" className="m-0 rounded-xl bg-danger-soft px-3.5 py-2.5 text-sm text-danger">
          {errorText(t, errorCode(visits.error))}
        </p>
      ) : null}

      {loading ? <p className="text-muted">{t("common.loading")}</p> : null}

      {visits.data && week.length === 0 ? (
        <div className="flex flex-col items-start gap-3 rounded-2xl bg-bg p-5 shadow-group">
          <span className="grid size-11 place-items-center rounded-xl bg-accent-soft text-accent">
            <Repeat className="size-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="m-0 text-[17px] font-semibold">{t("week.emptyTitle")}</h2>
            <p className="m-0 mt-0.5 text-[15px] text-muted">{t("week.emptyBody")}</p>
          </div>
          {planner && monday >= thisMonday ? (
            weeksToFill === null ? (
              <p className="m-0 text-[15px] text-muted">{t("week.tooFar", { weeks: MAX_PLAN_WEEKS })}</p>
            ) : (
              <Button variant="tinted" onClick={runGenerate} disabled={generate.isPending}>
                <CalendarPlus aria-hidden="true" />
                {t("week.generateThis", { week: weekNo })}
              </Button>
            )
          ) : null}
          <Link to="/customers" className="text-[15px] font-medium">
            {t("week.emptyAction")}
          </Link>
        </div>
      ) : null}

      {!loading && week.length > 0 && view === "board" ? (
        <>
          {cleaners.data?.length === 0 ? <p className="m-0 px-1 text-sm text-muted">{t("week.noCleaners")}</p> : null}
          {planner ? <p className="m-0 -mb-3 px-1 text-[13px] text-muted">{t("week.boardHint")}</p> : null}
          <WeekBoard
            caption={t("week.title", { week: weekNo })}
            monday={monday}
            today={today}
            rows={rows}
            visits={week}
            ctx={ctx}
            timeZone={company.timeZone}
            onOpen={planner ? (v) => setOpenId(v.id) : null}
          />
        </>
      ) : null}

      {!loading && week.length > 0 && view === "list" ? (
        <WeekList
          monday={monday}
          today={today}
          visits={week}
          timeZone={company.timeZone}
          areaName={(id) => areaName.get(id) ?? null}
          cleanerName={(id) => memberName.get(id) ?? null}
        />
      ) : null}

      <p className="m-0 px-1 text-[13px] text-muted">{t("week.nightly")}</p>

      {open ? (
        <AssignSheet
          visit={open}
          companyId={company.id}
          ctx={ctx}
          cleaners={cleaners.data ?? []}
          lookups={lookups}
          areaName={open.areaId ? (areaName.get(open.areaId) ?? null) : null}
          onClose={() => setOpenId(null)}
        />
      ) : null}

      {confirmPublish ? (
        <ConfirmDialog
          title={t("week.publishTitle", { week: weekNo })}
          body={[t("week.publishBody", { count: pending }), unassigned ? t("week.publishUnassigned", { count: unassigned }) : ""].filter(Boolean).join(" ")}
          confirmLabel={t("week.publish")}
          destructive={false}
          busy={publish.isPending}
          onClose={() => setConfirmPublish(false)}
          onConfirm={runPublish}
        />
      ) : null}
    </div>
  );
}

function Stat({ label, value, warn, accent }: { label: string; value: string; warn?: boolean; accent?: boolean }) {
  return (
    <div className="flex flex-col gap-0.5 border-line-soft px-4 py-3 even:border-l max-sm:[&:nth-child(n+3)]:border-t sm:[&:not(:first-child)]:border-l">
      <span className="text-[13px] text-muted">{label}</span>
      <span className={cn("text-[22px] leading-tight font-bold tracking-[-0.02em] tabular", warn && "text-warning", accent && "text-accent")}>{value}</span>
    </div>
  );
}
