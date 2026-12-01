import { CircleCheck, Thermometer } from "lucide-react";
import { AnimatePresence, MotionConfig } from "motion/react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useAppState } from "@/app/appStore";
import { CleanerSickDialog } from "@/app/cleaner/CleanerSickDialog";
import { OfferCard } from "@/app/cleaner/OfferCard";
import { VisitCard } from "@/app/cleaner/VisitCard";
import { useSession } from "@/app/session";
import { useNow } from "@/app/useOffers";
import { showToast } from "@/components/Toast";
import { LiveBadge } from "@/components/LiveBadge";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/i18n";
import { useI18n } from "@/i18n/useI18n";
import { buildCleanerDay } from "@/lib/cleanerDay";
import { openOffersFor } from "@/lib/offers";
import { formatTime } from "@/lib/time";

const DEFAULT_LOCAL_CLEANER = "c-aino";

/**
 * The cleaner's phone app: today's own visits, check-in / check-out and
 * "Olen sairas". Signed in, it shows the cleaner of the login (the database
 * only returns her own visits). In local mode a picker chooses whose view.
 */
export function CleanerPage() {
  const { t, lang } = useI18n();
  const { data } = useAppState();
  const session = useSession();
  const [localId, setLocalId] = useState(DEFAULT_LOCAL_CLEANER);
  const [sickOpen, setSickOpen] = useState(false);
  const pickerId = useId();
  const headingId = useId();
  const offersId = useId();
  const now = useNow();

  const cleanerId = session.status === "signedIn" ? (session.profile.cleanerId ?? "") : localId;
  const day = useMemo(() => buildCleanerDay(data, cleanerId), [data, cleanerId]);
  const offers = useMemo(() => openOffersFor(data, cleanerId, now), [data, cleanerId, now]);

  // Someone else was quicker: tell her, since the card just disappears.
  const lastOpen = useRef(new Map<string, string>());
  useEffect(() => {
    for (const o of data.offers) {
      const label = lastOpen.current.get(o.id);
      if (label && o.cleanerId === cleanerId && o.status === "filled") showToast(t("cleaner.filledLive", { visit: label }));
    }
    lastOpen.current = new Map(offers.map((m) => [m.offer.id, `${m.view.timeRange} ${m.view.customer.name}`]));
  }, [data, offers, cleanerId, t]);

  if (!day) return <p className="text-muted">{t("cleaner.notFound")}</p>;
  const firstName = day.cleaner.name.split(" ")[0] ?? day.cleaner.name;
  const affected = day.visits.filter((v) => v.checkIn === "none" && v.visit.startMin >= data.nowMin).length;

  return (
    <MotionConfig reducedMotion="user">
      <section className="mx-auto max-w-md space-y-5">
        {session.status === "local" && (
          <div className="card space-y-1 p-3">
            <label htmlFor={pickerId} className="text-sm font-medium">
              {t("cleaner.viewAs")}
            </label>
            <select
              id={pickerId}
              value={localId}
              onChange={(e) => setLocalId(e.target.value)}
              className="block min-h-11 w-full rounded-md border bg-bg px-3 text-base"
            >
              {data.cleaners.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <p className="m-0 text-xs text-muted">{t("cleaner.localHint")}</p>
          </div>
        )}

        <div>
          <h1 className="m-0 font-display text-[28px] leading-9 font-extrabold tracking-[-0.01em] text-brand">
            {t("cleaner.hello", { name: firstName })}
          </h1>
          <p className="m-0 mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-muted">
            <span className="tabular">{t("cleaner.today", { date: formatDate(data.date, lang), time: formatTime(data.nowMin) })}</span>
            <LiveBadge />
          </p>
        </div>

        {day.absence && (
          <div role="status" className="card flex gap-3 border-accent-strong/30 bg-success-soft p-4">
            <CircleCheck aria-hidden="true" className="mt-0.5 size-6 shrink-0 text-accent-strong" />
            <div className="space-y-1">
              <p className="m-0 font-display text-lg font-extrabold text-accent-strong">{t("cleaner.sickDoneTitle")}</p>
              <p className="m-0 text-sm">{t("cleaner.sickDoneBody", { time: formatTime(day.absence.atMin) })}</p>
              {day.absence.reason && <p className="m-0 text-sm text-muted">{t("cleaner.sickNote", { text: day.absence.reason })}</p>}
            </div>
          </div>
        )}

        {offers.length > 0 && (
          <section aria-labelledby={offersId} className="space-y-3">
            <div>
              <h2 id={offersId} className="m-0 font-display text-lg font-extrabold text-brand">
                {t("cleaner.offersTitle")} ({offers.length})
              </h2>
              <p className="m-0 text-sm text-muted">{t("cleaner.offerHint")}</p>
            </div>
            <ul className="m-0 grid list-none gap-3 p-0">
              <AnimatePresence initial={false}>
                {offers.map((m) => (
                  <OfferCard key={m.offer.id} item={m} cleanerId={cleanerId} now={now} />
                ))}
              </AnimatePresence>
            </ul>
          </section>
        )}

        <section aria-labelledby={headingId} className="space-y-3">
          <h2 id={headingId} className="m-0 flex items-baseline justify-between gap-2 font-display text-lg font-extrabold">
            {t("cleaner.visitsTitle")}
            {day.visits.length > 0 && (
              <span className="font-sans text-sm font-medium text-muted">{t("cleaner.remaining", { count: day.remaining })}</span>
            )}
          </h2>
          {day.visits.length > 0 ? (
            <ol className="m-0 grid list-none gap-3 p-0">
              <AnimatePresence initial={false}>
                {day.visits.map((v) => (
                  <VisitCard key={v.visit.id} view={v} cleanerId={cleanerId} />
                ))}
              </AnimatePresence>
            </ol>
          ) : (
            <p className="card m-0 p-4 text-muted">{t("cleaner.none")}</p>
          )}
        </section>

        {!day.absence && (
          <Button
            variant="outline"
            onClick={() => setSickOpen(true)}
            className="min-h-12 w-full border-danger/60 text-base text-danger hover:bg-danger-soft hover:text-danger"
          >
            <Thermometer aria-hidden="true" />
            {t("cleaner.sickButton")}
          </Button>
        )}

        <p className="m-0 text-center text-xs text-muted">{t("cleaner.privacy")}</p>

        <CleanerSickDialog
          open={sickOpen}
          cleanerId={cleanerId}
          affected={affected}
          onClose={() => setSickOpen(false)}
        />
      </section>
    </MotionConfig>
  );
}
