import type { ReactNode } from "react";
import { AlertTriangle, BadgeCheck, Ban, CheckCircle2, CircleX, Clock, ShieldAlert, UserPlus } from "lucide-react";
import { AnimatePresence, motion, MotionConfig } from "motion/react";
import { useMemo, useState } from "react";
import { appStore, useAppState } from "@/app/appStore";
import { useRunAction } from "@/app/dispatcher/useRunAction";
import { LiveBadge } from "@/components/LiveBadge";
import { StatusChip } from "@/components/StatusChip";
import { showToast } from "@/components/Toast";
import { Avatar } from "@/components/Avatar";
import { Button } from "@/components/ui/button";
import { describeError, describeViolation, formatDate, formatDuration } from "@/i18n";
import { useI18n } from "@/i18n/useI18n";
import type { VisitView } from "@/lib/board";
import { getCleaner, suggestTimeShifts } from "@/lib/logic";
import { escalatedVisits, figures, resolvedOtherwise, reviewQueue, type ReviewItem } from "@/lib/supervisor";
import { formatTime } from "@/lib/time";
import type { DemoData } from "@/lib/types";
import { cn } from "@/lib/utils";

const label = (v: VisitView) => `${formatTime(v.visit.startMin)} ${v.customer.name}`;

/**
 * Supervisor: approves or rejects overrides, decides escalated visits, and
 * sees today's figures. Only this role may approve (enforced in the database).
 */
export function SupervisorPage() {
  const { t, lang } = useI18n();
  const { data } = useAppState();
  const queue = useMemo(() => reviewQueue(data), [data]);
  const escalated = useMemo(() => escalatedVisits(data), [data]);
  const resolved = useMemo(() => resolvedOtherwise(data), [data]);
  const f = useMemo(() => figures(data), [data]);

  const avg =
    f.avgCoverMin === null ? "–" : f.avgCoverMin < 1 ? "< 1 min" : formatDuration(Math.round(f.avgCoverMin));

  return (
    <MotionConfig reducedMotion="user">
      <div className="mx-auto max-w-6xl space-y-5">
        <div>
          <h1 className="m-0 font-display text-[28px] leading-9 font-extrabold tracking-[-0.01em] text-brand">{t("nav.supervisor")}</h1>
          <p className="m-0 mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-muted">
            <span className="tabular">{t("board.subtitle", { date: formatDate(data.date, lang), time: formatTime(data.nowMin) })}</span>
            <LiveBadge />
          </p>
        </div>

        <section aria-label={t("sup.figures")} className="card grid grid-cols-2 sm:grid-cols-4 [&>*]:border-line max-sm:[&>*:nth-child(-n+2)]:border-b sm:[&>*:not(:last-child)]:border-r max-sm:[&>*:nth-child(odd)]:border-r">
          <Figure label={t("sup.fig.uncovered")} value={String(f.uncovered)} tone={f.uncovered > 0 ? "text-danger" : "text-text"} />
          <Figure label={t("sup.fig.overtime")} value={formatDuration(f.overtimeMin)} tone={f.overtimeMin > 0 ? "text-warning" : "text-text"} />
          <Figure label={t("sup.fig.avgCover")} value={avg} tone="text-text" hint={t("sup.fig.avgCoverHint")} />
          <Figure
            label={t("sup.fig.overrides")}
            value={String(f.overrides)}
            tone="text-text"
            {...(f.pending > 0 ? { hint: t("sup.fig.pending", { count: f.pending }), showHint: true } : {})}
          />
        </section>

        <div className="grid items-start gap-5 lg:grid-cols-2">
          <section aria-labelledby="queue-title" className="card overflow-hidden">
            <SectionHead id="queue-title" icon={<AlertTriangle aria-hidden="true" className="size-[18px] text-warning" />}>
              {t("sup.queueTitle")} ({queue.length})
            </SectionHead>
            {queue.length === 0 ? (
              <Empty text={t("sup.queueEmpty")} />
            ) : (
              <ul className="m-0 list-none divide-y divide-line p-0">
                <AnimatePresence initial={false}>
                  {queue.map((item) => (
                    <ReviewCard key={item.view.visit.id} data={data} item={item} />
                  ))}
                </AnimatePresence>
              </ul>
            )}
          </section>

          <section aria-labelledby="esc-title" className="card overflow-hidden">
            <SectionHead id="esc-title" icon={<ShieldAlert aria-hidden="true" className="size-[18px] text-warning" />}>
              {t("sup.escTitle")} ({escalated.length})
            </SectionHead>
            {escalated.length === 0 ? (
              <Empty text={t("sup.escEmpty")} />
            ) : (
              <ul className="m-0 list-none divide-y divide-line p-0">
                <AnimatePresence initial={false}>
                  {escalated.map((v) => (
                    <EscalationCard key={v.visit.id} data={data} view={v} />
                  ))}
                </AnimatePresence>
              </ul>
            )}
          </section>
        </div>

        {resolved.length > 0 && (
          <section aria-labelledby="resolved-title" className="card overflow-hidden">
            <SectionHead id="resolved-title">
              {t("sup.resolvedTitle")} ({resolved.length})
            </SectionHead>
            <ul className="m-0 list-none divide-y divide-line p-0">
              {resolved.map((v) => (
                <li key={v.visit.id} className="flex items-center justify-between gap-2 px-4 py-2.5 text-sm">
                  <span className="truncate">
                    <span className="font-semibold tabular-nums">{v.timeRange}</span> {v.customer.name}
                  </span>
                  <StatusChip status={v.visit.status} />
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </MotionConfig>
  );
}

/** One figure. Colour only when the number asks for attention. */
function Figure({ label, value, tone, hint, showHint }: { label: string; value: string; tone: string; hint?: string; showHint?: boolean }) {
  return (
    <div className="px-4 py-3" title={hint}>
      <div className={cn("font-display text-[22px] leading-7 font-extrabold tabular-nums", tone)}>{value}</div>
      <div className="text-xs text-muted">{label}</div>
      {hint && <div className={cn("text-[11px] text-warning", showHint ? "font-semibold" : "sr-only")}>{hint}</div>}
    </div>
  );
}

function SectionHead({ id, icon, children }: { id: string; icon?: ReactNode; children: ReactNode }) {
  return (
    <h2 id={id} className="m-0 flex items-center gap-2 border-b px-4 py-3 font-display text-base font-extrabold">
      {icon}
      {children}
    </h2>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <p className="m-0 flex items-center gap-2 px-4 py-4 text-sm text-muted">
      <CheckCircle2 aria-hidden="true" className="size-4 text-accent-strong" />
      {text}
    </p>
  );
}

const cardMotion = {
  layout: "position" as const,
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, scale: 0.98 },
};

function VisitHeader({ view }: { view: VisitView }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <p className="m-0 font-display text-[15px] font-bold">
        <span className="tabular-nums">{view.timeRange}</span> {view.customer.name}
      </p>
      <span className="text-sm text-muted">{view.districtName}</span>
    </div>
  );
}

function ReviewCard({ data, item }: { data: DemoData; item: ReviewItem }) {
  const { t, lang } = useI18n();
  const run = useRunAction();
  const visitId = item.view.visit.id;
  const what = label(item.view);

  return (
    <motion.li {...cardMotion} className="space-y-2 px-4 py-4">
      <VisitHeader view={item.view} />
      <p className="m-0 flex items-center gap-2 text-sm">
        <Avatar id={item.cleaner.id} name={item.cleaner.name} size="sm" />
        {t("sup.cleaner", { name: item.cleaner.name })}
      </p>
      {item.kind === "started" ? (
        <p className="m-0 text-sm text-warning">{t("sup.started", { name: item.cleaner.name })}</p>
      ) : (
        <>
          {item.violations.map((v) => (
            <p key={v.code} className="m-0 inline-flex rounded-md bg-warning-soft px-2 py-1 text-sm font-medium text-warning">
              {t("sup.override", { rule: describeViolation(t, data, v) })}
            </p>
          ))}
          {item.reason && <p className="m-0 text-sm text-muted">{t("sup.reason", { text: item.reason })}</p>}
        </>
      )}
      <div className="flex flex-wrap gap-2 pt-1">
        <Button onClick={() => void run({ type: "approveOverride", visitId }, t("sup.approved", { visit: what }))} className="min-h-11">
          <BadgeCheck aria-hidden="true" />
          {t("sup.approve")}
        </Button>
        <Button
          variant="outline"
          onClick={() => void run({ type: "rejectOverride", visitId, lang }, t("sup.rejected", { visit: what }))}
          className="min-h-11 hover:bg-danger-soft hover:text-danger"
        >
          <CircleX aria-hidden="true" />
          {t("sup.reject")}
        </Button>
      </div>
      <p className="m-0 text-xs text-muted">{t("sup.rejectHint")}</p>
    </motion.li>
  );
}

function EscalationCard({ data, view }: { data: DemoData; view: VisitView }) {
  const { t, lang } = useI18n();
  const run = useRunAction();
  const [busy, setBusy] = useState(false);
  const visitId = view.visit.id;
  const what = label(view);
  const slots = useMemo(() => suggestTimeShifts(data, visitId).slice(0, 4), [data, visitId]);

  // Two steps on the server (shift, then assign); each is checked again there.
  const shiftAndAssign = async (startMin: number, cleanerId: string) => {
    setBusy(true);
    const name = getCleaner(data, cleanerId).name;
    const shifted = await appStore.dispatch({ type: "shift", visitId, startMin, lang });
    const assigned = shifted.ok ? await appStore.dispatch({ type: "assign", visitId, cleanerId, lang }) : shifted;
    setBusy(false);
    if (assigned.ok) showToast(t("sup.doneShift", { visit: what, time: formatTime(startMin), name }), { undo: true });
    else showToast(describeError(t, appStore.getState().data, assigned.error), { tone: "error" });
  };

  return (
    <motion.li {...cardMotion} className="space-y-3 px-4 pt-4">
      <div className="space-y-1">
        <VisitHeader view={view} />
        {view.originalCleanerName && <p className="m-0 text-xs text-muted">{t("board.previously", { name: view.originalCleanerName })}</p>}
        {view.visit.note && view.visit.note !== "started" && (
          <p className="m-0 text-sm text-muted">{t("sup.escNote", { text: view.visit.note })}</p>
        )}
      </div>

      <div>
        <h3 className="m-0 mb-1.5 flex items-center gap-1.5 text-sm font-bold">
          <Clock aria-hidden="true" className="size-4" />
          {t("sup.shiftTitle")}
        </h3>
        {slots.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {slots.map((s) => (
              <Button
                key={s.startMin}
                size="sm"
                disabled={busy}
                onClick={() => void shiftAndAssign(s.startMin, s.candidateIds[0]!)}
                className="min-h-11"
              >
                {t("sup.shiftSlot", { time: formatTime(s.startMin), name: getCleaner(data, s.candidateIds[0]!).name })}
              </Button>
            ))}
          </div>
        ) : (
          <p className="m-0 text-sm text-muted">{t("sup.shiftNone")}</p>
        )}
      </div>

      <div className="-mx-4 divide-y divide-line border-t border-line">
        <Button
          variant="ghost"
          disabled={busy}
          onClick={() =>
            void run({ type: "resolveEscalation", visitId, outcome: "external", lang }, t("sup.doneExternal", { visit: what }))
          }
          className="h-auto min-h-12 w-full flex-col items-start gap-0 rounded-none px-4 py-2.5 text-left"
        >
          <span className="flex items-center gap-1.5">
            <UserPlus aria-hidden="true" />
            {t("sup.external")}
          </span>
          <span className="text-xs font-normal text-muted">{t("sup.externalHint")}</span>
        </Button>
        <Button
          variant="ghost"
          disabled={busy}
          onClick={() =>
            void run({ type: "resolveEscalation", visitId, outcome: "cancelled", lang }, t("sup.doneCancelled", { visit: what }))
          }
          className="h-auto min-h-12 w-full flex-col items-start gap-0 rounded-none px-4 py-2.5 text-left hover:bg-danger-soft"
        >
          <span className="flex items-center gap-1.5">
            <Ban aria-hidden="true" />
            {t("sup.cancel")}
          </span>
          <span className="text-xs font-normal text-muted">{t("sup.cancelHint")}</span>
        </Button>
      </div>
    </motion.li>
  );
}
