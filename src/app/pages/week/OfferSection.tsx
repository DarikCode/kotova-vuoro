import { PersonAvatar } from "@/app/PersonAvatar";
import { Send } from "lucide-react";
import { useState } from "react";
import { useSendOffers, useWithdrawOffers, type Offer } from "@/app/visits";
import { showToast } from "@/components/Toast";
import { Chip } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Group, SectionHeader } from "@/components/ui/card";
import { CheckChip } from "@/components/ui/field";
import { errorText, type MessageKey } from "@/i18n";
import { useI18n } from "@/i18n/useI18n";
import { errorCode } from "@/lib/errors";
import { defaultPicks, MAX_OFFERS, minutesLeft, offerStatus, type OfferStatus } from "@/lib/offers";

const STATUS_KEY: Record<Exclude<OfferStatus, "open">, MessageKey> = {
  accepted: "offer.statusAccepted",
  declined: "offer.statusDeclined",
  expired: "offer.statusExpired",
  filled: "offer.statusFilled",
  withdrawn: "offer.statusWithdrawn",
};

/**
 * Offering a visit nobody has to a few cleaners who fit: the first to accept
 * gets it. Shows how each person answered.
 */
export function OfferSection({
  visitId,
  companyId,
  eligibleIds,
  names,
  offers,
}: {
  visitId: string;
  companyId: string;
  /** Cleaners who fit without an exception, best first. */
  eligibleIds: string[];
  names: Map<string, string>;
  /** Offers already sent for this visit. */
  offers: Offer[];
}) {
  const { t } = useI18n();
  const send = useSendOffers(companyId);
  const withdraw = useWithdrawOffers(companyId);
  const now = new Date();
  const asked = new Set(offers.map((o) => o.cleanerId));
  const [picks, setPicks] = useState<string[]>(() => defaultPicks(eligibleIds.filter((id) => !asked.has(id))));
  const waiting = offers.filter((o) => offerStatus(o, now) === "open");

  function sendOffers() {
    send.mutate(
      { visitId, cleanerIds: picks },
      {
        onSuccess: (count) => showToast(t("offer.sent", { count })),
        onError: (e) => showToast(errorText(t, errorCode(e)), "error"),
      },
    );
  }

  return (
    <section aria-labelledby="offer-h" className="flex flex-col gap-2">
      <SectionHeader id="offer-h">{offers.length && !waiting.length ? t("offer.again") : t("offer.title")}</SectionHeader>
      {offers.length ? (
        <Group>
          <ul className="m-0 list-none p-0" aria-label={t("offer.sentTo")}>
            {offers.map((o) => {
              const status = offerStatus(o, now);
              const name = names.get(o.cleanerId) ?? "?";
              return (
                <li
                  key={o.id}
                  className="relative flex items-center gap-3 px-4 py-2.5 [&+&]:before:absolute [&+&]:before:top-0 [&+&]:before:right-0 [&+&]:before:left-4 [&+&]:before:h-px [&+&]:before:bg-line-soft"
                >
                  <PersonAvatar userId={o.cleanerId} name={name} size={28} />
                  <span className="min-w-0 flex-1 truncate text-[15px]">{name}</span>
                  <Chip tone={status === "open" || status === "accepted" ? "accent" : "neutral"}>
                    {status === "open" ? t("offer.statusOpen", { min: minutesLeft(o.expiresAt, now) }) : t(STATUS_KEY[status])}
                  </Chip>
                </li>
              );
            })}
          </ul>
        </Group>
      ) : null}

      {waiting.length ? (
        <Button
          variant="gray"
          size="sm"
          className="self-start"
          disabled={withdraw.isPending}
          onClick={() => withdraw.mutate(visitId, { onSuccess: () => showToast(t("offer.withdrawn")) })}
        >
          {t("offer.withdraw")}
        </Button>
      ) : eligibleIds.length === 0 ? (
        <p className="m-0 px-1 text-sm text-muted">{t("offer.noneToOffer")}</p>
      ) : (
        <Group className="flex flex-col gap-3 p-4">
          <p className="m-0 text-sm text-muted">{t("offer.lead")}</p>
          <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
            <legend className="mb-2 text-[13px] font-semibold text-muted">{t("offer.pick")}</legend>
            <div className="flex flex-wrap gap-2">
              {eligibleIds.map((id) => (
                <CheckChip
                  key={id}
                  checked={picks.includes(id)}
                  disabled={!picks.includes(id) && picks.length >= MAX_OFFERS}
                  onChange={(on) => setPicks(on ? [...picks, id] : picks.filter((x) => x !== id))}
                >
                  {names.get(id) ?? "?"}
                </CheckChip>
              ))}
            </div>
          </fieldset>
          <Button className="self-end" size="sm" disabled={picks.length === 0 || send.isPending} onClick={sendOffers}>
            <Send aria-hidden="true" />
            {t("offer.send", { count: picks.length })}
          </Button>
        </Group>
      )}
    </section>
  );
}
