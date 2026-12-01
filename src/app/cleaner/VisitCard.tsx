import { CircleCheck, CirclePlay, Loader2, MapPin, Sparkles, TriangleAlert } from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";
import { appStore } from "@/app/appStore";
import { useSkillText } from "@/app/dispatcher/SkillList";
import { StatusChip } from "@/components/StatusChip";
import { showToast } from "@/components/Toast";
import { Button } from "@/components/ui/button";
import { describeError } from "@/i18n";
import { useI18n } from "@/i18n/useI18n";
import type { CleanerVisit } from "@/lib/cleanerDay";
import { cn } from "@/lib/utils";

/** One of the cleaner's own visits, with the next step she can take. */
export function VisitCard({ view, cleanerId }: { view: CleanerVisit; cleanerId: string }) {
  const { t } = useI18n();
  const skillText = useSkillText();
  const [busy, setBusy] = useState(false);
  const { visit, customer, districtName, timeRange } = view;
  const label = `${timeRange} ${customer.name}`;

  const run = async (type: "checkIn" | "checkOut") => {
    setBusy(true);
    const result = await appStore.dispatch({ type, visitId: visit.id, cleanerId });
    setBusy(false);
    if (result.ok) showToast(t(type === "checkIn" ? "cleaner.started" : "cleaner.finished", { visit: label }));
    else showToast(describeError(t, appStore.getState().data, result.error), { tone: "error" });
  };

  return (
    <motion.li
      layout="position"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      className={cn(
        "rounded-lg border bg-bg p-4",
        view.checkIn === "in" && "border-brand-2 ring-1 ring-brand-2",
        view.checkIn === "out" && "bg-surface",
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className={cn("m-0 font-display text-xl font-extrabold tabular-nums", view.checkIn === "out" && "text-muted")}>
          {timeRange}
        </p>
        <div className="flex flex-wrap gap-1.5">
          {view.isNew && view.checkIn === "none" && (
            <span className="inline-flex items-center gap-1 rounded-full bg-success-soft px-2.5 py-0.5 text-xs font-medium text-accent-strong">
              <Sparkles aria-hidden="true" className="size-3" />
              {t("cleaner.new")}
            </span>
          )}
          {view.checkIn === "in" && (
            <span className="inline-flex items-center gap-1 rounded-full bg-planned-soft px-2.5 py-0.5 text-xs font-medium text-brand">
              <CirclePlay aria-hidden="true" className="size-3" />
              {t("checkin.in")}
            </span>
          )}
          {view.checkIn === "out" && (
            <span className="inline-flex items-center gap-1 rounded-full bg-success-soft px-2.5 py-0.5 text-xs font-medium text-accent-strong">
              <CircleCheck aria-hidden="true" className="size-3" />
              {t("checkin.out")}
            </span>
          )}
          {visit.status === "warning" && <StatusChip status="warning" />}
        </div>
      </div>

      <p className="m-0 mt-1 font-semibold">{customer.name}</p>
      <p className="m-0 flex items-center gap-1 text-sm text-muted">
        <MapPin aria-hidden="true" className="size-3.5 shrink-0" />
        {districtName} · {customer.addressHint}
      </p>
      <p className="m-0 text-sm text-muted">{skillText(visit.requiredSkills)}</p>

      {view.isNew && view.checkIn === "none" && <p className="m-0 mt-2 text-sm text-accent-strong">{t("cleaner.newHint")}</p>}
      {view.flagged && (
        <p className="m-0 mt-2 flex items-center gap-1.5 text-sm text-warning">
          <TriangleAlert aria-hidden="true" className="size-4 shrink-0" />
          {t("cleaner.flagged")}
        </p>
      )}

      {view.canCheckIn && (
        <Button
          onClick={() => void run("checkIn")}
          disabled={busy}
          aria-label={t("cleaner.startAria", { visit: label })}
          className="mt-3 min-h-12 w-full text-base"
        >
          {busy ? <Loader2 aria-hidden="true" className="animate-spin" /> : <CirclePlay aria-hidden="true" />}
          {t("cleaner.start")}
        </Button>
      )}
      {view.canCheckOut && (
        <Button
          onClick={() => void run("checkOut")}
          disabled={busy}
          aria-label={t("cleaner.finishAria", { visit: label })}
          className="mt-3 min-h-12 w-full bg-accent-strong text-base text-background hover:bg-accent-strong/90"
        >
          {busy ? <Loader2 aria-hidden="true" className="animate-spin" /> : <CircleCheck aria-hidden="true" />}
          {t("cleaner.finish")}
        </Button>
      )}
    </motion.li>
  );
}
