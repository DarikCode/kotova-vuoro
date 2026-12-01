import { Hourglass, Send, Undo2 } from "lucide-react";
import { useRunAction } from "@/app/dispatcher/useRunAction";
import { useNow } from "@/app/useOffers";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/useI18n";
import { getCleaner, MAX_OFFERS, OFFER_MINUTES, type Candidate } from "@/lib/logic";
import { minutesLeft, visitOffers } from "@/lib/offers";
import type { DemoData, OfferStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

const STATUS_TONE: Record<OfferStatus, string> = {
  open: "text-brand-2",
  accepted: "text-accent-strong",
  declined: "text-muted",
  expired: "text-warning",
  filled: "text-muted",
  withdrawn: "text-muted",
};

/**
 * "Tarjoa 3 parhaalle": send the visit to the best eligible cleaners' phones,
 * or, while an offer is out, show who has answered and how long is left.
 */
export function OfferBox({
  data,
  visitId,
  eligible,
  onOffered,
}: {
  data: DemoData;
  visitId: string;
  eligible: Candidate[];
  onOffered: () => void;
}) {
  const { t, lang } = useI18n();
  const run = useRunAction();
  const now = useNow();
  const state = visitOffers(data, visitId, now);
  const top = eligible.slice(0, MAX_OFFERS);
  const name = (id: string) => getCleaner(data, id).name;

  if (state.open.length > 0) {
    const min = minutesLeft(state.expiresAtMs!, now);
    return (
      <section aria-labelledby="offer-title" className="space-y-2 rounded-lg border border-brand-2/40 bg-planned-soft p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id="offer-title" className="m-0 flex items-center gap-1.5 text-sm font-bold text-brand">
            <Hourglass aria-hidden="true" className="size-4" />
            {t("offer.waitingTitle")}
          </h3>
          <span className="text-sm font-medium tabular-nums text-brand-2">
            {min > 0 ? t("offer.timeLeft", { min }) : t("offer.timeLeftSoon")}
          </span>
        </div>
        <ul className="m-0 list-none space-y-1 p-0 text-sm">
          {state.round.map((o) => (
            <li key={o.id} className="flex justify-between gap-2">
              <span>{name(o.cleanerId)}</span>
              <span className={cn("font-medium", STATUS_TONE[o.status])}>{t(`offer.status.${o.status}`)}</span>
            </li>
          ))}
        </ul>
        <p className="m-0 text-xs text-muted">{t("offer.directHint")}</p>
        <Button
          variant="outline"
          size="sm"
          className="min-h-11"
          onClick={() => void run({ type: "withdrawOffers", visitId }, t("offer.withdrawn"))}
        >
          <Undo2 aria-hidden="true" />
          {t("offer.withdraw")}
        </Button>
      </section>
    );
  }

  if (top.length === 0) return null;

  const send = async () => {
    const ok = await run(
      { type: "offer", visitId, cleanerIds: top.map((c) => c.cleanerId), lang },
      t("offer.sent", { names: top.map((c) => name(c.cleanerId).split(" ")[0]).join(", ") }),
    );
    if (ok) onOffered();
  };

  return (
    <div className="space-y-1.5">
      {state.outcome && (
        <p className="m-0 flex items-center gap-1.5 text-sm font-medium text-warning">
          <Hourglass aria-hidden="true" className="size-4" />
          {t(state.outcome === "expired" ? "lane.expired" : "lane.allDeclined")}
        </p>
      )}
      <Button variant="outline" onClick={() => void send()} className="min-h-11 w-full border-brand-2/50 text-brand">
        <Send aria-hidden="true" />
        {t("offer.button", { count: top.length })}
      </Button>
      <p className="m-0 text-xs text-muted">
        {t("offer.buttonHint", { min: OFFER_MINUTES })}
      </p>
    </div>
  );
}
