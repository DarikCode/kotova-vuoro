import { AlertCircle, CheckCircle2, Hourglass, Search, Send } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useSkillText } from "@/app/dispatcher/SkillList";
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
  const skillText = useSkillText();

  if (visits.length === 0) {
    if (!hadAbsences) return null;
    return (
      <p className="m-0 flex items-center gap-2 rounded-lg border border-accent-strong/30 bg-success-soft px-4 py-3 text-sm font-medium text-accent-strong">
        <CheckCircle2 aria-hidden="true" className="size-4" />
        {t("board.uncoveredEmpty")}
      </p>
    );
  }

  return (
    <section aria-labelledby="uncovered-title" className="rounded-lg border-2 border-danger/40 bg-danger-soft/50 p-3">
      <h2 id="uncovered-title" className="m-0 mb-2 flex items-center gap-2 text-base font-bold text-danger">
        <AlertCircle aria-hidden="true" className="size-5" />
        {t("board.uncoveredTitle")} ({visits.length})
      </h2>
      <ul className="m-0 grid list-none gap-2 p-0 sm:grid-cols-2 lg:grid-cols-4">
        <AnimatePresence initial={false}>
          {visits.map(({ visit, customer, districtName, timeRange, originalCleanerName }) => (
            <motion.li
              key={visit.id}
              layoutId={visit.id}
              transition={{ type: "spring", stiffness: 420, damping: 38 }}
              className="flex flex-col rounded-md border border-danger/40 bg-bg p-3"
            >
              <div className="text-sm font-bold tabular-nums text-danger">{timeRange}</div>
              <div className="truncate font-semibold">{customer.name}</div>
              <div className="truncate text-sm text-muted">
                {districtName} · {skillText(visit.requiredSkills)}
              </div>
              {originalCleanerName && (
                <div className="mt-1 text-xs text-muted">{t("board.previously", { name: originalCleanerName })}</div>
              )}
              <OfferLine state={offersFor(visit.id)} now={now} />
              <Button
                size="sm"
                onClick={() => onFind(visit.id)}
                aria-label={`${t("lane.find")}: ${timeRange} ${customer.name}`}
                className="mt-3 min-h-11 self-start"
              >
                <Search aria-hidden="true" />
                {t("lane.find")}
              </Button>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </section>
  );
}

function OfferLine({ state, now }: { state: VisitOffers; now: number }) {
  const { t } = useI18n();
  if (state.open.length > 0) {
    const min = minutesLeft(state.expiresAtMs!, now);
    return (
      <div className="mt-1 flex items-center gap-1 text-xs font-medium text-brand-2">
        <Send aria-hidden="true" className="size-3" />
        {t("lane.offered", { count: state.open.length, time: min > 0 ? t("offer.timeLeft", { min }) : t("offer.timeLeftSoon") })}
      </div>
    );
  }
  if (!state.outcome) return null;
  return (
    <div className="mt-1 flex items-center gap-1 text-xs font-medium text-warning">
      <Hourglass aria-hidden="true" className="size-3" />
      {t(state.outcome === "expired" ? "lane.expired" : "lane.allDeclined")}
    </div>
  );
}
