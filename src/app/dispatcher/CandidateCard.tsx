import { AlertTriangle, Check, Heart, MapPin, UserCheck } from "lucide-react";
import { motion } from "motion/react";
import { Button } from "@/components/ui/button";
import { describeViolation, formatDuration } from "@/i18n";
import { useI18n } from "@/i18n/useI18n";
import { getCleaner, type Candidate } from "@/lib/logic";
import type { DemoData } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Why this cleaner is suggested, as short human reasons. */
function useReasons(data: DemoData, c: Candidate) {
  const { t } = useI18n();
  const from = c.fromHome
    ? t("reason.fromHome")
    : (data.districts.find((d) => d.id === c.fromDistrict)?.name ?? c.fromDistrict);
  const reasons = [{ icon: MapPin, text: t("cover.travelFrom", { min: c.travelMin, from }) }];
  if (c.isPreferred) reasons.push({ icon: Heart, text: t("reason.preferred") });
  else if (c.knowsCustomer) reasons.push({ icon: UserCheck, text: t("reason.knows") });
  if (c.remainingWeeklyMin >= 0) {
    reasons.push({ icon: Check, text: t("reason.weekLeft", { amount: formatDuration(c.remainingWeeklyMin) }) });
  }
  return reasons;
}

export function CandidateCard({
  data,
  candidate,
  rank,
  kind,
  onApprove,
}: {
  data: DemoData;
  candidate: Candidate;
  rank: number;
  kind: "eligible" | "overridable";
  onApprove: () => void;
}) {
  const { t } = useI18n();
  const cleaner = getCleaner(data, candidate.cleanerId);
  const reasons = useReasons(data, candidate);

  return (
    <motion.li
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.16, delay: Math.min(rank, 5) * 0.03 }}
      className={cn(
        "rounded-lg border bg-bg p-3",
        rank === 0 && kind === "eligible" && "border-accent-strong/50 ring-1 ring-accent-strong/20",
        kind === "overridable" && "border-warning/40",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="font-semibold">{cleaner.name}</div>
          {/* Score bar: decorative, the number is in the label. */}
          <div className="mt-1 flex items-center gap-2">
            <div aria-hidden="true" className="h-1.5 w-24 overflow-hidden rounded-full bg-surface-2">
              <div
                className={cn("h-full rounded-full", kind === "eligible" ? "bg-accent-strong" : "bg-warning")}
                style={{ width: `${candidate.score}%` }}
              />
            </div>
            <span className="whitespace-nowrap text-xs font-medium tabular-nums text-muted">
              {t("cover.scoreLabel", { score: candidate.score })}
            </span>
          </div>
        </div>
        {kind === "eligible" ? (
          <Button
            onClick={onApprove}
            aria-label={t("cover.approveAria", { name: cleaner.name })}
            className="min-h-11 shrink-0"
          >
            {t("cover.approve")}
          </Button>
        ) : (
          <Button
            variant="outline"
            onClick={onApprove}
            aria-label={t("cover.useOverrideAria", { name: cleaner.name })}
            className="min-h-11 shrink-0 border-warning/50 text-warning hover:bg-warning-soft"
          >
            {t("cover.useOverride")}
          </Button>
        )}
      </div>

      <ul className="m-0 mt-2 flex list-none flex-wrap gap-x-3 gap-y-1 p-0 text-xs text-muted">
        {reasons.map(({ icon: Icon, text }) => (
          <li key={text} className="flex items-center gap-1">
            <Icon aria-hidden="true" className="size-3.5" />
            {text}
          </li>
        ))}
      </ul>

      {candidate.violations.length > 0 && (
        <ul className="m-0 mt-2 list-none space-y-1 p-0">
          {candidate.violations.map((v) => (
            <li key={v.code} className="flex items-start gap-1.5 text-sm font-medium text-warning">
              <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              {describeViolation(t, data, v)}
            </li>
          ))}
        </ul>
      )}
    </motion.li>
  );
}
