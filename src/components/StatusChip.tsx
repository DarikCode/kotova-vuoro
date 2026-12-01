import { useI18n } from "@/i18n/useI18n";
import type { VisitStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

export type { VisitStatus };

const STYLES: Record<VisitStatus, string> = {
  planned: "bg-planned-soft text-brand",
  covered: "bg-success-soft text-accent-strong",
  uncovered: "bg-danger-soft text-danger",
  warning: "bg-warning-soft text-warning",
  moved: "bg-surface-2 text-muted",
  escalated: "bg-warning-soft text-warning",
  external: "bg-surface-2 text-muted",
  cancelled: "bg-surface-2 text-muted",
};

/** Status is always shown as text + colour, never colour alone. */
export function StatusChip({ status, label }: { status: VisitStatus; label?: string }) {
  const { t } = useI18n();
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium",
        STYLES[status],
      )}
    >
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      {label ?? t(`status.${status}`)}
    </span>
  );
}
