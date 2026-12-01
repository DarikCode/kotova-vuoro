import {
  AlertTriangle,
  ArrowRight,
  CalendarArrowUp,
  Ban,
  BadgeCheck,
  CircleCheck,
  CirclePlay,
  CircleX,
  Hourglass,
  Send,
  ThumbsDown,
  Undo2,
  UserPlus,
  Clock,
  Info,
  ShieldAlert,
  Thermometer,
  type LucideIcon,
} from "lucide-react";
import { describeLog } from "@/i18n";
import { useI18n } from "@/i18n/useI18n";
import type { DemoData, LogType } from "@/lib/types";
import { cn } from "@/lib/utils";

const ICONS: Record<LogType, { icon: LucideIcon; tone: string }> = {
  sick: { icon: Thermometer, tone: "text-danger" },
  sick_duplicate: { icon: Info, tone: "text-muted" },
  assign: { icon: ArrowRight, tone: "text-accent-strong" },
  assign_override: { icon: AlertTriangle, tone: "text-warning" },
  shift: { icon: Clock, tone: "text-brand-2" },
  move_day: { icon: CalendarArrowUp, tone: "text-muted" },
  escalate: { icon: ShieldAlert, tone: "text-warning" },
  started_flagged: { icon: AlertTriangle, tone: "text-warning" },
  check_in: { icon: CirclePlay, tone: "text-brand-2" },
  check_out: { icon: CircleCheck, tone: "text-accent-strong" },
  offer: { icon: Send, tone: "text-brand-2" },
  offer_accepted: { icon: ArrowRight, tone: "text-accent-strong" },
  offer_declined: { icon: ThumbsDown, tone: "text-muted" },
  offer_expired: { icon: Hourglass, tone: "text-warning" },
  offers_withdrawn: { icon: Undo2, tone: "text-muted" },
  override_approved: { icon: BadgeCheck, tone: "text-accent-strong" },
  override_rejected: { icon: CircleX, tone: "text-danger" },
  external: { icon: UserPlus, tone: "text-brand-2" },
  cancelled: { icon: Ban, tone: "text-muted" },
};

/** What happened, newest first. Free text (override reasons) is plain text, never HTML. */
export function ActivityLog({ data }: { data: DemoData }) {
  const { t } = useI18n();
  return (
    <section aria-labelledby="log-title" className="rounded-lg border bg-bg">
      <header className="border-b px-4 py-3">
        <h2 id="log-title" className="m-0 text-base font-bold">
          {t("activity.title")} <span className="font-normal text-muted">({data.log.length})</span>
        </h2>
        <p className="m-0 text-xs text-muted">{t("activity.latest")}</p>
      </header>
      {data.log.length === 0 ? (
        <p className="m-0 px-4 py-6 text-sm text-muted">{t("activity.empty")}</p>
      ) : (
        <ol className="m-0 list-none divide-y p-0 lg:max-h-[28rem] lg:overflow-y-auto">
          {data.log.map((entry) => {
            const { icon: Icon, tone } = ICONS[entry.type];
            return (
              <li key={entry.id} className="flex items-start gap-2.5 px-4 py-2.5 text-sm">
                <Icon aria-hidden="true" className={cn("mt-0.5 size-4 shrink-0", tone)} />
                <span>{describeLog(t, data, entry)}</span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
