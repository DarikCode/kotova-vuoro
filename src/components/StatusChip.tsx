import { cn } from "@/lib/utils";

export type VisitStatus = "planned" | "covered" | "uncovered" | "warning" | "moved" | "escalated";

const LABELS_FI: Record<VisitStatus, string> = {
  planned: "Suunniteltu",
  covered: "Katettu",
  uncovered: "Kattamatta",
  warning: "Varoitus",
  moved: "Siirretty",
  escalated: "Eskaloitu",
};

const STYLES: Record<VisitStatus, string> = {
  planned: "bg-planned-soft text-brand",
  covered: "bg-success-soft text-accent-strong",
  uncovered: "bg-danger-soft text-danger",
  warning: "bg-warning-soft text-warning",
  moved: "bg-surface-2 text-muted",
  escalated: "bg-warning-soft text-warning",
};

/** Status is always shown as text + colour, never colour alone. */
export function StatusChip({ status, label }: { status: VisitStatus; label?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium",
        STYLES[status],
      )}
    >
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      {label ?? LABELS_FI[status]}
    </span>
  );
}
