import { Hourglass, Loader2, MapPin, ThumbsUp } from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";
import { appStore } from "@/app/appStore";
import { useSkillText } from "@/app/dispatcher/SkillList";
import { showToast } from "@/components/Toast";
import { Button } from "@/components/ui/button";
import { describeError } from "@/i18n";
import { useI18n } from "@/i18n/useI18n";
import { minutesLeft, type MyOffer } from "@/lib/offers";

/** A visit offered to this cleaner: take it, or say she can't. First to accept wins. */
export function OfferCard({ item, cleanerId, now }: { item: MyOffer; cleanerId: string; now: number }) {
  const { t } = useI18n();
  const skillText = useSkillText();
  const [busy, setBusy] = useState<"accept" | "decline" | null>(null);
  const { offer, view } = item;
  const label = `${view.timeRange} ${view.customer.name}`;
  const min = minutesLeft(Date.parse(offer.expiresAt), now);

  const answer = async (kind: "accept" | "decline") => {
    setBusy(kind);
    const result = await appStore.dispatch({ type: kind === "accept" ? "acceptOffer" : "declineOffer", offerId: offer.id, cleanerId });
    setBusy(null);
    if (result.ok) showToast(t(kind === "accept" ? "cleaner.accepted" : "cleaner.declined", { visit: label }));
    else showToast(describeError(t, appStore.getState().data, result.error), { tone: "error" });
  };

  return (
    <motion.li
      layout="position"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      className="card border-brand/25 p-4 ring-4 ring-planned-soft"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="m-0 font-display text-xl font-extrabold tabular-nums text-brand">{view.timeRange}</p>
        <span className="inline-flex items-center gap-1 rounded-full bg-planned-soft px-2.5 py-0.5 text-xs font-semibold text-brand tabular">
          <Hourglass aria-hidden="true" className="size-3" />
          {min > 0 ? t("offer.timeLeft", { min }) : t("offer.timeLeftSoon")}
        </span>
      </div>
      <p className="m-0 mt-1 font-semibold">{view.customer.name}</p>
      <p className="m-0 flex items-center gap-1 text-sm text-muted">
        <MapPin aria-hidden="true" className="size-3.5 shrink-0" />
        {view.districtName} · {view.customer.addressHint}
      </p>
      <p className="m-0 text-sm text-muted">{skillText(view.visit.requiredSkills)}</p>
      <div className="mt-3 grid grid-cols-[2fr_1fr] gap-2">
        <Button
          onClick={() => void answer("accept")}
          disabled={busy !== null}
          aria-label={t("cleaner.acceptAria", { visit: label })}
          className="min-h-12 text-base"
        >
          {busy === "accept" ? <Loader2 aria-hidden="true" className="animate-spin" /> : <ThumbsUp aria-hidden="true" />}
          {t("cleaner.accept")}
        </Button>
        <Button
          variant="outline"
          onClick={() => void answer("decline")}
          disabled={busy !== null}
          aria-label={t("cleaner.declineAria", { visit: label })}
          className="min-h-12 text-base hover:bg-surface-2"
        >
          {t("cleaner.decline")}
        </Button>
      </div>
    </motion.li>
  );
}
