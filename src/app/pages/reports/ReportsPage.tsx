import { ChevronDown, Download } from "lucide-react";
import { Fragment, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { useMembers } from "@/app/data";
import { FixTimesSheet } from "@/app/pages/reports/FixTimesSheet";
import { HoursChart } from "@/app/pages/reports/HoursChart";
import { useHoursVisits } from "@/app/reports";
import { useReadySession } from "@/app/session";
import { showToast } from "@/components/Toast";
import { Chip } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Group, LargeTitle } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";
import { errorText, formatDuration } from "@/i18n";
import { useI18n } from "@/i18n/useI18n";
import { addDays, formatClock, formatDate, formatDayShort, localDate } from "@/lib/datetime";
import { errorCode } from "@/lib/errors";
import {
  MAX_REPORT_DAYS,
  monthOf,
  needsFixing,
  previousMonth,
  stateLabel,
  summarize,
  summaryCsv,
  totals,
  visitsCsv,
  visitState,
  workedMinutes,
  type HoursVisit,
  type VisitState,
} from "@/lib/hours";
import { daysBetween, mondayOf } from "@/lib/recurrence";
import { canFixHours } from "@/lib/roles";
import { cn } from "@/lib/utils";

const isDate = (v: string | null): v is string => v !== null && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

const STATE_TONE: Record<VisitState, "success" | "warning" | "danger" | "accent" | "neutral"> = {
  done: "success",
  open: "warning",
  missed: "danger",
  active: "accent",
  upcoming: "neutral",
};

function download(filename: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** "+1 h 15 min" / "−20 min" / "0 min" */
const signedDuration = (min: number) => (min > 0 ? `+${formatDuration(min)}` : min < 0 ? `−${formatDuration(min)}` : formatDuration(0));

/**
 * Worked hours per cleaner for a period, from check-ins, with the visits
 * behind them. Supervisors and admins fix missing times here; everyone in
 * the office can download the hours as CSV for payroll.
 */
export function ReportsPage() {
  const { t, lang } = useI18n();
  const s = useReadySession();
  const { company } = s.current;
  const fixer = canFixHours(s.current.roles);
  const today = localDate(new Date(), company.timeZone);
  const [params, setParams] = useSearchParams();
  const fallback = monthOf(today);
  const from = isDate(params.get("from")) ? params.get("from")! : fallback.from;
  const to = isDate(params.get("to")) ? params.get("to")! : fallback.to;
  const span = daysBetween(from, to);
  const validPeriod = span >= 0 && span < MAX_REPORT_DAYS;

  const visits = useHoursVisits(company.id, validPeriod ? from : today, validPeriod ? to : today);
  const members = useMembers(company.id);
  const [openRow, setOpenRow] = useState<string | null>(null);
  const [fixing, setFixing] = useState<HoursVisit | null>(null);

  // States (done, missed, …) are judged at the time the visits were loaded.
  const now = useMemo(() => (visits.dataUpdatedAt ? new Date(visits.dataUpdatedAt) : new Date()), [visits.dataUpdatedAt]);
  const memberName = useMemo(() => new Map((members.data ?? []).map((m) => [m.userId, m.displayName])), [members.data]);
  const nameOf = (id: string) => memberName.get(id) ?? "?";
  const all = visits.data ?? [];
  const rows = summarize(all, now, nameOf);
  const sum = totals(rows);

  function setPeriod(p: { from: string; to: string }) {
    const next = new URLSearchParams(params);
    next.set("from", p.from);
    next.set("to", p.to);
    setParams(next, { replace: true });
    setOpenRow(null);
  }

  const thisMonday = mondayOf(today);
  const presets = [
    { label: t("reports.thisMonth"), period: monthOf(today) },
    { label: t("reports.lastMonth"), period: previousMonth(today) },
    { label: t("reports.thisWeek"), period: { from: thisMonday, to: addDays(thisMonday, 6) } },
    { label: t("reports.lastWeek"), period: { from: addDays(thisMonday, -7), to: addDays(thisMonday, -1) } },
  ];

  function exportCsv(kind: "summary" | "visits") {
    const file = `${kind === "summary" ? (lang === "fi" ? "tunnit" : "hours") : lang === "fi" ? "kaynnit" : "visits"}-${from}-${to}.csv`;
    download(file, kind === "summary" ? summaryCsv(rows, nameOf, lang) : visitsCsv(all, now, nameOf, company.timeZone, lang));
    showToast(t("reports.downloaded", { file }));
  }

  return (
    <div className="flex flex-col gap-6">
      <LargeTitle
        title={t("reports.title")}
        subtitle={<span className="tabular">{`${formatDate(from, lang)} – ${formatDate(to, lang)}`}</span>}
        actions={
          <>
            <Button variant="gray" onClick={() => exportCsv("visits")} disabled={!visits.data || rows.length === 0}>
              <Download aria-hidden="true" />
              {t("reports.downloadVisits")}
            </Button>
            <Button onClick={() => exportCsv("summary")} disabled={!visits.data || rows.length === 0}>
              <Download aria-hidden="true" />
              {t("reports.downloadSummary")}
            </Button>
          </>
        }
      />

      <fieldset className="m-0 flex flex-wrap items-end gap-3 border-0 p-0">
        <legend className="sr-only">{t("reports.period")}</legend>
        <div className="w-[170px]">
          <Field label={t("reports.from")}>
            {(p) => <Input {...p} type="date" value={from} max={to} onChange={(e) => isDate(e.target.value) && setPeriod({ from: e.target.value, to })} />}
          </Field>
        </div>
        <div className="w-[170px]">
          <Field label={t("reports.to")}>
            {(p) => <Input {...p} type="date" value={to} min={from} onChange={(e) => isDate(e.target.value) && setPeriod({ from, to: e.target.value })} />}
          </Field>
        </div>
        <div className="flex flex-wrap gap-1.5 pb-1">
          {presets.map((p) => {
            const active = p.period.from === from && p.period.to === to;
            return (
              <Button key={p.label} variant={active ? "tinted" : "plain"} size="sm" aria-pressed={active} onClick={() => setPeriod(p.period)}>
                {p.label}
              </Button>
            );
          })}
        </div>
      </fieldset>

      {!validPeriod ? (
        <p role="alert" className="m-0 rounded-xl bg-danger-soft px-3.5 py-2.5 text-sm text-danger">
          {t("reports.invalidPeriod")}
        </p>
      ) : null}
      {visits.isError ? (
        <p role="alert" className="m-0 rounded-xl bg-danger-soft px-3.5 py-2.5 text-sm text-danger">
          {errorText(t, errorCode(visits.error))}
        </p>
      ) : null}

      <Group className="grid grid-cols-2 sm:grid-cols-4" aria-live="polite">
        <Stat label={t("reports.statDone")} value={visits.data ? t("reports.statDoneValue", { done: sum.done, total: sum.visits }) : "–"} />
        <Stat label={t("reports.statWorked")} value={visits.data ? formatDuration(sum.workedMin) : "–"} accent />
        <Stat label={t("reports.statPlanned")} value={visits.data ? formatDuration(sum.plannedMin) : "–"} />
        <Stat label={t("reports.statToFix")} value={visits.data ? String(sum.toFix) : "–"} warn={sum.toFix > 0} />
      </Group>

      {visits.data && validPeriod && rows.length > 0 ? <HoursChart visits={all} from={from} to={to} today={today} now={now} /> : null}

      {visits.isPending ? <p className="m-0 text-muted">{t("common.loading")}</p> : null}

      {visits.data && rows.length === 0 && validPeriod ? (
        <p className="m-0 rounded-2xl bg-bg p-5 text-[15px] text-muted shadow-group">{t("reports.empty")}</p>
      ) : null}

      {rows.length > 0 ? (
        <Group className="overflow-x-auto">
          <table className="w-full border-collapse text-[15px]">
            <caption className="sr-only">{t("reports.tableCaption")}</caption>
            <thead>
              <tr className="text-left text-[13px] text-muted">
                <th scope="col" className="px-4 py-2.5 font-semibold">{t("reports.colCleaner")}</th>
                <th scope="col" className="px-3 py-2.5 text-right font-semibold">{t("reports.colVisits")}</th>
                <th scope="col" className="px-3 py-2.5 text-right font-semibold">{t("reports.colPlanned")}</th>
                <th scope="col" className="px-3 py-2.5 text-right font-semibold">{t("reports.colWorked")}</th>
                <th scope="col" className="px-3 py-2.5 text-right font-semibold">{t("reports.colDiff")}</th>
                <th scope="col" className="px-4 py-2.5 text-right font-semibold">{t("reports.colToFix")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const name = nameOf(r.cleanerId);
                const expanded = openRow === r.cleanerId;
                const detailId = `hours-${r.cleanerId}`;
                return (
                  <Fragment key={r.cleanerId}>
                    <tr className="border-t border-line-soft">
                      <th scope="row" className="px-2 py-1.5 text-left font-semibold">
                        <button
                          type="button"
                          aria-expanded={expanded}
                          aria-controls={detailId}
                          aria-label={expanded ? t("reports.hideVisits", { name }) : t("reports.showVisits", { name })}
                          onClick={() => setOpenRow(expanded ? null : r.cleanerId)}
                          className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left font-semibold text-text hover:bg-sidebar"
                        >
                          <ChevronDown className={cn("size-4 shrink-0 text-muted transition-transform", !expanded && "-rotate-90")} aria-hidden="true" />
                          {name}
                        </button>
                      </th>
                      <td className="px-3 py-2 text-right tabular">{`${r.done} / ${r.visits}`}</td>
                      <td className="px-3 py-2 text-right tabular">{formatDuration(r.plannedMin)}</td>
                      <td className="px-3 py-2 text-right font-semibold tabular">{formatDuration(r.workedMin)}</td>
                      <td className={cn("px-3 py-2 text-right tabular", r.workedMin - r.donePlannedMin < 0 && "text-warning")}>
                        {signedDuration(r.workedMin - r.donePlannedMin)}
                      </td>
                      <td className="px-4 py-2 text-right">
                        {r.toFix > 0 ? <Chip tone="warning">{r.toFix}</Chip> : <span className="text-faint">0</span>}
                      </td>
                    </tr>
                    {expanded ? (
                      <tr id={detailId}>
                        <td colSpan={6} className="bg-sidebar px-3 pb-3">
                          <CleanerVisits
                            name={name}
                            visits={all.filter((v) => v.cleanerId === r.cleanerId && v.status === "planned")}
                            now={now}
                            timeZone={company.timeZone}
                            onFix={fixer ? setFixing : null}
                          />
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </Group>
      ) : null}

      <p className="m-0 px-1 text-[13px] text-muted">{t("reports.diffHint")}</p>

      {fixing ? <FixTimesSheet visit={fixing} companyId={company.id} timeZone={company.timeZone} onClose={() => setFixing(null)} /> : null}
    </div>
  );
}

function CleanerVisits({
  name,
  visits,
  now,
  timeZone,
  onFix,
}: {
  name: string;
  visits: HoursVisit[];
  now: Date;
  timeZone: string;
  onFix: ((v: HoursVisit) => void) | null;
}) {
  const { t, lang } = useI18n();
  const clock = (d: Date | null) => (d ? formatClock(d, timeZone) : "–");
  return (
    <table className="mt-1 w-full border-collapse text-sm">
      <caption className="px-1 py-2 text-left text-[13px] font-semibold text-muted">{t("reports.visitsOf", { name })}</caption>
      <thead>
        <tr className="text-left text-[12px] text-muted">
          <th scope="col" className="px-2 py-1.5 font-semibold">{t("reports.colDate")}</th>
          <th scope="col" className="px-2 py-1.5 font-semibold">{t("reports.colCustomer")}</th>
          <th scope="col" className="px-2 py-1.5 font-semibold">{t("reports.colPlannedTime")}</th>
          <th scope="col" className="px-2 py-1.5 font-semibold">{t("reports.colIn")}</th>
          <th scope="col" className="px-2 py-1.5 font-semibold">{t("reports.colOut")}</th>
          <th scope="col" className="px-2 py-1.5 text-right font-semibold">{t("reports.colWorked")}</th>
          <th scope="col" className="px-2 py-1.5 font-semibold">{t("reports.colState")}</th>
          {onFix ? <td /> : null}
        </tr>
      </thead>
      <tbody>
        {visits.map((v) => {
          const state = visitState(v, now);
          const worked = workedMinutes(v);
          const day = formatDayShort(v.onDate, lang);
          return (
            <tr key={v.id} className="border-t border-line-soft">
              <td className="px-2 py-2 whitespace-nowrap tabular">{day}</td>
              <td className="px-2 py-2">
                <span className="block">{v.customerName}</span>
                <span className="block text-[12px] text-muted">{v.address}</span>
              </td>
              <td className="px-2 py-2 whitespace-nowrap tabular">{`${clock(v.startsAt)}–${clock(v.endsAt)}`}</td>
              <td className="px-2 py-2 tabular">{clock(v.checkedInAt)}</td>
              <td className="px-2 py-2 tabular">{clock(v.checkedOutAt)}</td>
              <td className="px-2 py-2 text-right tabular">{worked === null ? "–" : formatDuration(worked)}</td>
              <td className="px-2 py-2">
                <span className="flex flex-wrap gap-1">
                  <Chip tone={STATE_TONE[state]}>{stateLabel(state, lang)}</Chip>
                  {v.timesFixedReason ? (
                    <Chip tone="neutral" title={v.timesFixedReason}>
                      {t("reports.fixed")}
                    </Chip>
                  ) : null}
                </span>
              </td>
              {onFix ? (
                <td className="px-2 py-2 text-right">
                  {state === "done" || needsFixing(state) ? (
                    <Button
                      variant={needsFixing(state) ? "tinted" : "plain"}
                      size="sm"
                      aria-label={t("reports.fixAria", { customer: v.customerName, date: day })}
                      onClick={() => onFix(v)}
                    >
                      {t("reports.fix")}
                    </Button>
                  ) : null}
                </td>
              ) : null}
            </tr>
          );
        })}
      </tbody>
    </table>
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
