import { AlertCircle, CheckCircle2, Hourglass, Search, Send } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/useI18n";
import type { VisitView } from "@/lib/board";
import { minutesLeft, type VisitOffers } from "@/lib/offers";

/** Visits nobody has right now. Always at the top so nothing is forgotten. */
export function UncoveredLane({
  visits,
  hadAbsences,
  offersFor,
  now,
  onFind,
}: {
  visits: VisitView[];
  hadAbsences: boolean;
  /** Offer state of a visit (who was asked, time left). */
  offersFor: (visitId: string) => VisitOffers;
  now: number;
  onFind: (visitId: string) => void;
}) {
  const { t } = useI18n();

  if (visits.length === 0) {
    if (!hadAbsences) return null;
    return (
      <p className="m-0 flex items-center gap-2 card border-accent-strong/25 px-4 py-3 text-sm font-medium text-accent-strong">
        <CheckCircle2 aria-hidden="true" className="size-4" />
        {t("board.uncoveredEmpty")}
      </p>
    );
  }

  return (
    <section
      aria-labelledby="uncovered-title"
      className="card @container border-danger/30 py-3 pr-3 pl-4"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 max-sm:flex-col max-sm:items-stretch">
      <h2 id="uncovered-title" className="m-0 flex shrink-0 items-center gap-2 font-display text-base font-extrabold text-danger">
        <AlertCircle aria-hidden="true" className="size-[18px]" />
        {t("board.uncoveredTitle")} ({visits.length})
      </h2>
      {/* Wide row: title, chips, action. Narrow: title and action, chips below. */}
      <ul className="order-3 m-0 flex w-full min-w-0 list-none flex-wrap gap-2 p-0 max-sm:flex-col @[64rem]:order-2 @[64rem]:w-auto @[64rem]:flex-1">
        <AnimatePresence initial={false}>
          {visits.map(({ visit, customer, timeRange }) => (
            <motion.li key={visit.id} layoutId={visit.id} transition={{ type: "spring", stiffness: 420, damping: 38 }} className="flex max-w-full max-sm:w-full">
              <button
                type="button"
                onClick={() => onFind(visit.id)}
                className="flex min-h-11 w-full max-w-full cursor-pointer items-center gap-2 rounded-full sm:w-auto border border-danger/25 bg-danger-soft/50 py-1 pr-3.5 pl-3 text-left transition-colors hover:border-danger/50 hover:bg-danger-soft"
              >
                <span aria-hidden="true" className="size-2.5 shrink-0 rounded-[3px] border border-dashed border-danger" />
                <span className="min-w-0">
                  <span className="flex items-baseline gap-1.5 text-sm">
                    <span className="sr-only">{t("lane.find")}: </span>
                    <span className="shrink-0 font-bold text-text tabular-nums">{timeRange}</span>
                    <span className="truncate text-text">{customer.name}</span>
                  </span>
                  <OfferLine state={offersFor(visit.id)} now={now} />
                </span>
              </button>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      <Button onClick={() => onFind(visits[0]!.visit.id)} className="order-2 ml-auto min-h-11 shrink-0 px-4 max-sm:ml-0 @[64rem]:order-3">
        <Search aria-hidden="true" />
        {t("lane.start")}
      </Button>
      </div>
    </section>
  );
}

function OfferLine({ state, now }: { state: VisitOffers; now: number }) {
  const { t } = useI18n();
  if (state.open.length > 0) {
    const min = minutesLeft(state.expiresAtMs!, now);
    return (
      <div className="flex items-center gap-1 text-[11px] font-medium text-brand-2">
        <Send aria-hidden="true" className="size-3" />
        {t("lane.offered", { count: state.open.length, time: min > 0 ? t("offer.timeLeft", { min }) : t("offer.timeLeftSoon") })}
      </div>
    );
  }
  if (!state.outcome) return null;
  return (
    <div className="flex items-center gap-1 text-[11px] font-medium text-warning">
      <Hourglass aria-hidden="true" className="size-3" />
      {t(state.outcome === "expired" ? "lane.expired" : "lane.allDeclined")}
    </div>
  );
}
