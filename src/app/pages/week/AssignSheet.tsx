import { PersonAvatar } from "@/app/PersonAvatar";
import { AlertTriangle, Ban, ChevronDown } from "lucide-react";
import { useState, type ReactNode } from "react";
import { toPlanVisit, problemText, type ProblemLookups } from "@/app/pages/week/plan";
import { OfferSection } from "@/app/pages/week/OfferSection";
import { useAssignVisit, useSetVisitCancelled, type Cleaner, type Offer, type Visit } from "@/app/visits";
import { showToast } from "@/components/Toast";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/animate-ui/components/radix/dialog";
import { Chip } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Group, SectionHeader } from "@/components/ui/card";
import { Field, Textarea } from "@/components/ui/field";
import { errorText, formatDuration } from "@/i18n";
import { useI18n } from "@/i18n/useI18n";
import { currentProblems, MIN_REASON_LENGTH, rankCleaners, type Candidate, type PlanContext, type Problem } from "@/lib/assign";
import { formatClock, formatDayShort } from "@/lib/datetime";
import { errorCode } from "@/lib/errors";
import { cn } from "@/lib/utils";

export function AssignSheet({
  visit,
  companyId,
  ctx,
  cleaners,
  lookups,
  areaName,
  publishNow = false,
  offers,
  onClose,
}: {
  visit: Visit;
  companyId: string;
  ctx: PlanContext;
  cleaners: Cleaner[];
  lookups: ProblemLookups;
  areaName: string | null;
  /** Same-day changes reach the cleaners' phones straight away. */
  publishNow?: boolean;
  /** Offers sent for this visit; when given, the sheet can send more. */
  offers?: Offer[];
  onClose: () => void;
}) {
  const { t, lang } = useI18n();
  const assign = useAssignVisit(companyId);
  const cancel = useSetVisitCancelled(companyId);
  const [override, setOverride] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const plan = toPlanVisit(visit);
  const ranking = rankCleaners(ctx, plan);
  const name = new Map(cleaners.map((c) => [c.id, c.name]));
  const current = visit.cleanerId;
  const currentName = current ? (name.get(current) ?? "?") : null;
  const cancelled = visit.status === "cancelled";
  const tz = lookups.timeZone;
  const busy = assign.isPending || cancel.isPending;

  function give(cleanerId: string, withReason: string | null) {
    setFormError(null);
    assign.mutate(
      { visitId: visit.id, cleanerId, reason: withReason, publish: publishNow },
      {
        onSuccess: () => {
          showToast(t("assign.assigned", { name: name.get(cleanerId) ?? "" }));
          onClose();
        },
        onError: (e) => setFormError(errorText(t, errorCode(e))),
      },
    );
  }

  function confirmOverride() {
    if (!override) return;
    if (reason.trim().length < MIN_REASON_LENGTH) {
      setReasonError(t("assign.reasonShort"));
      return;
    }
    give(override, reason);
  }

  function remove() {
    assign.mutate(
      { visitId: visit.id, cleanerId: null, reason: null, publish: publishNow },
      { onSuccess: () => showToast(t("assign.removed")), onError: (e) => setFormError(errorText(t, errorCode(e))) },
    );
  }

  function toggleCancelled() {
    cancel.mutate(
      { visitId: visit.id, cancelled: !cancelled, publish: publishNow },
      {
        onSuccess: () => {
          showToast(cancelled ? t("assign.restoredToast") : t("assign.cancelledToast"));
          onClose();
        },
        onError: (e) => setFormError(errorText(t, errorCode(e))),
      },
    );
  }

  const details = (c: Candidate) =>
    [
      c.fromHome ? t("assign.fromHome", { min: c.travelMin }) : t("assign.fromPrevious", { min: c.travelMin }),
      c.isPreferred ? t("assign.preferred") : c.knowsSite ? t("assign.knows") : null,
      c.weekLeftMin >= 0 ? t("assign.weekLeft", { time: formatDuration(c.weekLeftMin) }) : null,
    ]
      .filter(Boolean)
      .join(" · ");

  const currentIssues = current ? currentProblems(ctx, plan) : [];

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent closeLabel={t("common.close")} className="flex max-h-[min(90dvh,860px)] flex-col gap-0 rounded-3xl border-0 p-0 shadow-float sm:max-w-[560px]">
        <DialogHeader className="px-6 pt-6 pb-4">
          <DialogTitle className="pr-8 text-[22px] font-bold tracking-[-0.02em]">{visit.customerName}</DialogTitle>
          <DialogDescription className="text-[15px]">
            <span className="tabular">
              {formatDayShort(visit.onDate, lang)} · {formatClock(visit.startsAt, tz)}–{formatClock(visit.endsAt, tz)}
            </span>
            {` · ${visit.address}`}
            {areaName ? ` · ${areaName}` : ""}
          </DialogDescription>
        </DialogHeader>

        <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-6 pb-4">
          <section aria-labelledby="assign-current-h" className="flex flex-col gap-2">
            <SectionHeader id="assign-current-h">{t("assign.cleaner")}</SectionHeader>
            <Group className="flex flex-col gap-2 p-4">
              <div className="flex items-center gap-3">
                {currentName ? (
                  <>
                    <PersonAvatar userId={current} name={currentName} size={32} />
                    <span className="flex-1 font-semibold">{currentName}</span>
                    {!cancelled ? (
                      <Button variant="gray" size="sm" onClick={remove} disabled={busy}>
                        {t("assign.remove")}
                      </Button>
                    ) : null}
                  </>
                ) : (
                  <Chip tone="warning">{t("assign.nobody")}</Chip>
                )}
              </div>
              {currentIssues.length ? <ProblemList problems={currentIssues} lookups={lookups} /> : null}
              {visit.overrideReason && current ? (
                <p className="m-0 text-[13px] text-muted">{t("assign.overrideNote", { reason: visit.overrideReason })}</p>
              ) : null}
              {cancelled ? <p className="m-0 text-sm text-muted">{t("assign.cancelledNote")}</p> : null}
            </Group>
          </section>

          {!cancelled ? (
            <>
              <section aria-labelledby="assign-fits-h" className="flex flex-col gap-2">
                <SectionHeader id="assign-fits-h">{t("assign.fits")}</SectionHeader>
                {ranking.eligible.length === 0 ? (
                  <p className="m-0 px-1 text-sm text-muted">{t("assign.noneFit")}</p>
                ) : (
                  <Group>
                    <ul className="m-0 list-none p-0">
                      {ranking.eligible.map((c) => (
                        <CandidateRow key={c.cleanerId} userId={c.cleanerId} name={name.get(c.cleanerId) ?? ""} detail={details(c)} score={c.score}>
                          <Button variant="tinted" size="sm" disabled={busy} onClick={() => give(c.cleanerId, null)} aria-label={t("assign.give", { name: name.get(c.cleanerId) ?? "" })}>
                            {t("assign.choose")}
                          </Button>
                        </CandidateRow>
                      ))}
                    </ul>
                  </Group>
                )}
              </section>

              {offers && !current && visit.endsAt.getTime() > Date.now() ? (
                <OfferSection
                  visitId={visit.id}
                  companyId={companyId}
                  eligibleIds={ranking.eligible.map((c) => c.cleanerId)}
                  names={name}
                  offers={offers}
                />
              ) : null}

              {ranking.overridable.length ? (
                <section aria-labelledby="assign-reason-h" className="flex flex-col gap-2">
                  <SectionHeader id="assign-reason-h">{t("assign.needsReason")}</SectionHeader>
                  <Group>
                    <ul className="m-0 list-none p-0">
                      {ranking.overridable.map((c) => (
                        <CandidateRow
                          key={c.cleanerId}
                          userId={c.cleanerId}
                          name={name.get(c.cleanerId) ?? ""}
                          detail={details(c)}
                          score={c.score}
                          extra={
                            <>
                              <ProblemList problems={c.problems} lookups={lookups} />
                              {override === c.cleanerId ? (
                                <div className="mt-2 flex flex-col gap-2">
                                  <Field label={t("assign.reason")} hint={t("assign.reasonHint")} error={reasonError}>
                                    {(p) => (
                                      <Textarea
                                        {...p}
                                        autoFocus
                                        value={reason}
                                        maxLength={300}
                                        onChange={(e) => {
                                          setReason(e.target.value);
                                          setReasonError(null);
                                        }}
                                      />
                                    )}
                                  </Field>
                                  <Button className="self-end" size="sm" disabled={busy} onClick={confirmOverride}>
                                    {t("assign.confirmOverride")}
                                  </Button>
                                </div>
                              ) : null}
                            </>
                          }
                        >
                          {override === c.cleanerId ? null : (
                            <Button
                              variant="gray"
                              size="sm"
                              disabled={busy}
                              onClick={() => {
                                setOverride(c.cleanerId);
                                setReason("");
                                setReasonError(null);
                              }}
                              aria-label={t("assign.give", { name: name.get(c.cleanerId) ?? "" })}
                            >
                              {t("assign.choose")}
                            </Button>
                          )}
                        </CandidateRow>
                      ))}
                    </ul>
                  </Group>
                </section>
              ) : null}

              {ranking.excluded.length ? (
                <details className="group rounded-2xl bg-bg shadow-group">
                  <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-4 text-[15px] font-medium [&::-webkit-details-marker]:hidden">
                    <Ban className="size-4 text-muted" aria-hidden="true" />
                    {t("assign.excluded", { count: ranking.excluded.length })}
                    <ChevronDown className="ml-auto size-4 text-faint transition-transform group-open:rotate-180" aria-hidden="true" />
                  </summary>
                  <ul className="m-0 list-none border-t border-line-soft p-0">
                    {ranking.excluded.map((c) => (
                      <li key={c.cleanerId} className="flex items-start gap-3 px-4 py-2.5">
                        <PersonAvatar userId={c.cleanerId} name={name.get(c.cleanerId) ?? ""} size={28} />
                        <div className="min-w-0 flex-1">
                          <div className="text-[15px] font-medium">{name.get(c.cleanerId)}</div>
                          <ProblemList problems={c.problems.filter((p) => p.hard)} lookups={lookups} />
                        </div>
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null}
            </>
          ) : null}
        </div>

        {formError ? (
          <p role="alert" className="mx-6 mb-3 rounded-xl bg-danger-soft px-3.5 py-2.5 text-sm text-danger">
            {formError}
          </p>
        ) : null}
        <DialogFooter className="items-center gap-2 border-t border-line-soft px-6 py-4 sm:justify-between">
          <Button variant={cancelled ? "gray" : "destructive-tinted"} onClick={toggleCancelled} disabled={busy}>
            {cancelled ? t("assign.restore") : t("assign.cancel")}
          </Button>
          <Button variant="gray" onClick={onClose}>
            {t("common.close")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CandidateRow({
  userId,
  name,
  detail,
  score,
  extra,
  children,
}: {
  userId: string;
  name: string;
  detail: string;
  score: number;
  extra?: ReactNode;
  children: ReactNode;
}) {
  const { t } = useI18n();
  return (
    <li className="relative flex items-start gap-3 px-4 py-3 [&+&]:before:absolute [&+&]:before:top-0 [&+&]:before:right-0 [&+&]:before:left-4 [&+&]:before:h-px [&+&]:before:bg-line-soft">
      <PersonAvatar userId={userId} name={name} size={32} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate font-semibold">{name}</span>
          <span className="shrink-0 text-[13px] font-semibold text-accent tabular">{t("assign.points", { score })}</span>
        </div>
        <div className="text-[13px] text-muted">{detail}</div>
        {extra}
      </div>
      {children}
    </li>
  );
}

export function ProblemList({ problems, lookups }: { problems: Problem[]; lookups: ProblemLookups }) {
  const { t } = useI18n();
  return (
    <ul className="m-0 mt-1 flex list-none flex-col gap-0.5 p-0">
      {problems.map((p) => (
        <li key={p.code} className={cn("flex items-start gap-1.5 text-[13px]", p.hard ? "text-danger" : "text-warning")}>
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          {problemText(p, t, lookups)}
        </li>
      ))}
    </ul>
  );
}
