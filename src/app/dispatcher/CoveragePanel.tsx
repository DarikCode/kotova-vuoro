import { CheckCircle2, ChevronLeft, ChevronRight, MapPin, Wrench } from "lucide-react";
import { useMemo, useState } from "react";
import { appStore } from "@/app/appStore";
import { CandidateCard } from "@/app/dispatcher/CandidateCard";
import { NoCandidateOptions } from "@/app/dispatcher/NoCandidateOptions";
import { OfferBox } from "@/app/dispatcher/OfferBox";
import { OverrideDialog } from "@/app/dispatcher/OverrideDialog";
import { useSkillText } from "@/app/dispatcher/SkillList";
import { useRunAction } from "@/app/dispatcher/useRunAction";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/animate-ui/components/radix/sheet";
import { Button } from "@/components/ui/button";
import { useMediaQuery } from "@/hooks/use-media-query";
import { describeViolation } from "@/i18n";
import { useI18n } from "@/i18n/useI18n";
import { visitView } from "@/lib/board";
import {
  getCleaner,
  isOfferOpen,
  rankCandidates,
  suggestTimeShifts,
  uncoveredVisits,
  type Candidate,
} from "@/lib/logic";
import { formatTime } from "@/lib/time";
import type { DemoData } from "@/lib/types";

/**
 * Step-by-step re-coverage. Works through the uncovered visits one at a
 * time; after each decision it moves to the next one automatically.
 */
export function CoveragePanel({
  data,
  open,
  visitId,
  onVisitChange,
  onClose,
}: {
  data: DemoData;
  open: boolean;
  /** Visit being handled; null shows the "all covered" state. */
  visitId: string | null;
  onVisitChange: (id: string | null) => void;
  onClose: () => void;
}) {
  const { t, lang } = useI18n();
  const skillText = useSkillText();
  const run = useRunAction();
  const [overrideFor, setOverrideFor] = useState<Candidate | null>(null);
  const docked = useMediaQuery("(min-width: 1280px)");

  const queue = uncoveredVisits(data);
  const index = queue.findIndex((v) => v.id === visitId);
  const visit = index >= 0 ? queue[index]! : null;

  const ranking = useMemo(() => (visit ? rankCandidates(data, visit) : null), [data, visit]);
  const slots = useMemo(
    () => (visit && ranking && ranking.eligible.length === 0 ? suggestTimeShifts(data, visit.id) : []),
    [data, visit, ranking],
  );

  const view = visit ? visitView(data, visit) : null;
  const label = view ? `${formatTime(view.visit.startMin)} ${view.customer.name}` : "";

  /** After an action the visit leaves the queue; continue with what is now at the same position. */
  const advance = (after: DemoData = data) => {
    const remaining = uncoveredVisits(after);
    onVisitChange(remaining[Math.min(Math.max(index, 0), remaining.length - 1)]?.id ?? null);
  };

  /** After sending offers the visit stays uncovered: go to the next one nobody has been asked about. */
  const advanceAfterOffer = () => {
    const after = appStore.getState().data;
    const now = Date.now();
    const waiting = (id: string) => after.offers.some((o) => o.visitId === id && isOfferOpen(o, now));
    const remaining = uncoveredVisits(after);
    const next = [...remaining.slice(index + 1), ...remaining.slice(0, index)].find((v) => !waiting(v.id));
    if (next) onVisitChange(next.id);
  };

  const thenAdvance = async (ok: Promise<boolean>) => {
    if (await ok) advance(appStore.getState().data);
  };

  const approve = (c: Candidate, overrideReason?: string) => {
    if (!visit) return;
    const name = getCleaner(data, c.cleanerId).name;
    void thenAdvance(
      run(
        { type: "assign", visitId: visit.id, cleanerId: c.cleanerId, lang, ...(overrideReason ? { overrideReason } : {}) },
        t(overrideReason ? "toast.overridden" : "toast.assigned", { visit: label, cleaner: name }),
      ),
    );
  };

  // Shifting keeps the visit uncovered (at a new time), so the panel stays on it.
  const shift = (startMin: number) =>
    visit &&
    void run({ type: "shift", visitId: visit.id, startMin, lang }, t("toast.shifted", { visit: label, time: formatTime(startMin) }));
  const moveDay = () =>
    visit && void thenAdvance(run({ type: "moveDay", visitId: visit.id, lang }, t("toast.movedDay", { visit: label })));
  const escalate = () =>
    visit && void thenAdvance(run({ type: "escalate", visitId: visit.id }, t("toast.escalated", { visit: label })));

  return (
    <>
      {/* On a wide screen the panel docks beside the board (no dimming, no
          focus trap) so the schedule stays readable; on a phone it covers. */}
      <Sheet open={open} onOpenChange={(o) => !o && onClose()} modal={!docked}>
        <SheetContent
          side="right"
          closeLabel={t("common.close")}
          overlay={!docked}
          onInteractOutside={(e) => docked && e.preventDefault()}
          // Docked: below the 56px app bar, so the header stays usable.
          style={docked ? { top: 56, bottom: 0, height: "auto" } : undefined}
          className="w-full max-w-full overflow-y-auto border-line-strong sm:w-[30rem] [box-shadow:var(--shadow-panel)]"
        >
          <SheetHeader className="border-b pr-14">
            <div className="flex items-center justify-between gap-2">
              <SheetTitle className="font-display text-base font-extrabold text-brand">{t("cover.title")}</SheetTitle>
              {queue.length > 0 && visit && (
                <div className="flex items-center gap-1 text-sm text-muted">
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={t("cover.prev")}
                    disabled={index <= 0}
                    onClick={() => onVisitChange(queue[index - 1]!.id)}
                    className="size-11"
                  >
                    <ChevronLeft aria-hidden="true" />
                  </Button>
                  <span className="tabular-nums">{t("cover.progress", { n: index + 1, total: queue.length })}</span>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={t("cover.next")}
                    disabled={index >= queue.length - 1}
                    onClick={() => onVisitChange(queue[index + 1]!.id)}
                    className="size-11"
                  >
                    <ChevronRight aria-hidden="true" />
                  </Button>
                </div>
              )}
            </div>
            {view ? (
              <SheetDescription asChild>
                <div className="space-y-0.5 text-text">
                  <div className="flex items-center gap-2 font-display text-xl font-extrabold tabular-nums">
                    <span aria-hidden="true" className="size-3 rounded-[3px] border-2 border-dashed border-danger" />
                    {view.timeRange}
                  </div>
                  <div className="text-base font-semibold">{view.customer.name}</div>
                  <div className="flex flex-wrap gap-x-3 text-sm text-muted">
                    <span className="flex items-center gap-1">
                      <MapPin aria-hidden="true" className="size-3.5" />
                      {view.districtName}, {view.customer.addressHint}
                    </span>
                    <span className="flex items-center gap-1">
                      <Wrench aria-hidden="true" className="size-3.5" />
                      {skillText(view.visit.requiredSkills)}
                    </span>
                  </div>
                  {view.originalCleanerName && (
                    <div className="text-xs text-muted">{t("board.previously", { name: view.originalCleanerName })}</div>
                  )}
                </div>
              </SheetDescription>
            ) : (
              <SheetDescription className="sr-only">{t("cover.allDone")}</SheetDescription>
            )}
          </SheetHeader>

          <div className="space-y-5 px-4 pb-6">
            {!visit && (
              <div className="flex flex-col items-center gap-2 py-10 text-center">
                <CheckCircle2 aria-hidden="true" className="size-12 text-accent-strong" />
                <p className="m-0 text-lg font-bold">{t("cover.allDone")}</p>
                <p className="m-0 text-sm text-muted">{t("cover.allDoneBody")}</p>
                <Button onClick={onClose} className="mt-2 min-h-11">
                  {t("common.close")}
                </Button>
              </div>
            )}

            {visit && ranking && (
              <>
                {ranking.eligible.length > 0 ? (
                  <section aria-labelledby="rec-title">
                    <div className="mb-3">
                      <OfferBox
                        data={data}
                        visitId={visit.id}
                        eligible={ranking.eligible}
                        onOffered={advanceAfterOffer}
                      />
                    </div>
                    <h3 id="rec-title" className="m-0 mb-2 font-display text-sm font-extrabold text-text">
                      {t("cover.recommended")}
                    </h3>
                    <ul className="m-0 grid list-none gap-2 p-0">
                      {ranking.eligible.map((c, i) => (
                        <CandidateCard
                          key={`${visit.id}-${c.cleanerId}`}
                          data={data}
                          candidate={c}
                          rank={i}
                          kind="eligible"
                          visit={visit}
                          onApprove={() => approve(c)}
                        />
                      ))}
                    </ul>
                  </section>
                ) : (
                  <NoCandidateOptions data={data} slots={slots} onShift={shift} onMoveDay={moveDay} onEscalate={escalate} />
                )}

                {ranking.overridable.length > 0 && (
                  <section aria-labelledby="ovr-title">
                    <h3 id="ovr-title" className="m-0 mb-2 font-display text-sm font-extrabold text-warning">
                      {t("cover.needsOverride")}
                    </h3>
                    <ul className="m-0 grid list-none gap-2 p-0">
                      {ranking.overridable.map((c, i) => (
                        <CandidateCard
                          key={`${visit.id}-${c.cleanerId}`}
                          data={data}
                          candidate={c}
                          rank={i}
                          kind="overridable"
                          visit={visit}
                          onApprove={() => setOverrideFor(c)}
                        />
                      ))}
                    </ul>
                  </section>
                )}

                {ranking.excluded.length > 0 && (
                  <details className="group rounded-[10px] border bg-surface">
                    <summary className="flex min-h-11 cursor-pointer items-center px-3 text-sm font-semibold">
                      {t("cover.whyNot", { count: ranking.excluded.length })}
                    </summary>
                    <ul className="m-0 list-none space-y-2 border-t p-3">
                      {ranking.excluded.map((c) => (
                        <li key={c.cleanerId} className="text-sm">
                          <span className="font-medium">{getCleaner(data, c.cleanerId).name}</span>
                          <span className="text-muted">
                            {" – "}
                            {c.violations.map((v) => describeViolation(t, data, v)).join("; ")}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </>
            )}
          </div>
        </SheetContent>
      </Sheet>

      <OverrideDialog
        data={data}
        candidate={overrideFor}
        onClose={() => setOverrideFor(null)}
        onConfirm={(reason) => {
          const c = overrideFor;
          setOverrideFor(null);
          if (c) approve(c, reason);
        }}
      />
    </>
  );
}
