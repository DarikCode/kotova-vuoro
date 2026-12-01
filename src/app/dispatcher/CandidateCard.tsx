import { AlertTriangle, Check, Heart, MapPin, UserCheck } from "lucide-react";
import { motion } from "motion/react";
import { Button } from "@/components/ui/button";
import { describeViolation, formatDuration } from "@/i18n";
import { useI18n } from "@/i18n/useI18n";
import { getCleaner, type Candidate } from "@/lib/logic";
import { Avatar } from "@/components/Avatar";
import { timelinePosition } from "@/lib/board";
import { formatTime, visitEnd } from "@/lib/time";
import type { DemoData, Visit } from "@/lib/types";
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

/**
 * The candidate's day at a glance: their visits on a 07–20 track with the
 * uncovered visit dropped into its slot. This, not a score, is why the
 * dispatcher can trust (or question) the suggestion.
 */
function DayStrip({ data, cleanerId, target, kind }: { data: DemoData; cleanerId: string; target: Visit; kind: "eligible" | "overridable" }) {
  const { t } = useI18n();
  const own = data.visits.filter((v) => v.cleanerId === cleanerId && v.id !== target.id).sort((a, b) => a.startMin - b.startMin);
  const slot = timelinePosition(target.startMin, target.durationMin);
  const summary = own.map((v) => `${formatTime(v.startMin)}–${formatTime(visitEnd(v))}`).join(", ");
  return (
    <div className="mt-2.5">
      <div
        role="img"
        aria-label={t("cover.dayAria", { visits: summary || t("row.noVisits"), slot: `${formatTime(target.startMin)}–${formatTime(visitEnd(target))}` })}
        className="relative h-5 rounded-[4px] bg-surface-2/70"
      >
        {own.map((v) => {
          const p = timelinePosition(v.startMin, v.durationMin);
          return (
            <span
              key={v.id}
              className="absolute inset-y-[3px] rounded-[3px] border border-planned-line bg-planned-soft"
              style={{ left: `${p.leftPct}%`, width: `${p.widthPct}%` }}
            />
          );
        })}
        <span
          className={cn(
            "absolute inset-y-0 rounded-[3px] border-2",
            kind === "eligible" ? "border-accent-strong bg-success-soft" : "border-warning bg-warning-soft",
          )}
          style={{ left: `${slot.leftPct}%`, width: `${slot.widthPct}%` }}
        />
      </div>
      <div aria-hidden="true" className="relative mt-0.5 h-3.5 text-[10px] text-muted tabular">
        {[7, 10, 13, 16, 19].map((h) => (
          <span key={h} className="absolute" style={{ left: `${timelinePosition(h * 60, 0).leftPct}%` }}>
            {String(h).padStart(2, "0")}
          </span>
        ))}
      </div>
    </div>
  );
}

export function CandidateCard({
  data,
  candidate,
  rank,
  kind,
  visit,
  onApprove,
}: {
  data: DemoData;
  candidate: Candidate;
  rank: number;
  kind: "eligible" | "overridable";
  /** The visit being covered (shown in the candidate's day strip). */
  visit: Visit;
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
        "card p-3",
        rank === 0 && kind === "eligible" && "border-brand/35 shadow-[0_1px_0_var(--line),0_6px_16px_-10px_rgb(0_12_84/0.35)]",
        kind === "overridable" && "border-warning/35",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <Avatar id={cleaner.id} name={cleaner.name} />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="truncate font-display text-[15px] font-bold">{cleaner.name}</span>
              {rank === 0 && kind === "eligible" && (
                <span className="shrink-0 rounded-sm bg-success-soft px-1.5 py-px text-[11px] font-semibold text-accent-strong">
                  {t("cover.best")}
                </span>
              )}
            </div>
            <div className="text-xs text-muted">{reasons[0]?.text}</div>
          </div>
        </div>
        {kind === "eligible" ? (
          <Button
            variant={rank === 0 ? "default" : "outline"}
            onClick={onApprove}
            aria-label={t("cover.approveAria", { name: cleaner.name })}
            className="min-h-11 shrink-0 px-4"
          >
            {t("cover.approve")}
          </Button>
        ) : (
          <Button
            variant="outline"
            onClick={onApprove}
            aria-label={t("cover.useOverrideAria", { name: cleaner.name })}
            className="min-h-11 shrink-0 border-warning/45 text-warning hover:border-warning/60 hover:bg-warning-soft"
          >
            {t("cover.useOverride")}
          </Button>
        )}
      </div>

      <DayStrip data={data} cleanerId={cleaner.id} target={visit} kind={kind} />

      <ul className="m-0 mt-2 flex list-none flex-wrap gap-x-3 gap-y-1 p-0 text-xs text-muted">
        {reasons.slice(1).map(({ icon: Icon, text }) => (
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
