import { useI18n } from "@/i18n/useI18n";
import { formatDuration } from "@/i18n";
import type { CleanerRow } from "@/lib/board";
import { cn } from "@/lib/utils";

/** Name, sick badge and hours for one cleaner. */
export function CleanerInfo({ row }: { row: CleanerRow }) {
  const { t } = useI18n();
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-2">
        <span className={cn("truncate font-semibold", row.sick && "text-muted line-through decoration-1")}>
          {row.cleaner.name}
        </span>
        {row.sick && (
          <span className="shrink-0 rounded-full bg-danger-soft px-2 py-0.5 text-xs font-semibold text-danger">
            {t("row.sick")}
          </span>
        )}
      </div>
      {!row.sick && (
        <div className="truncate text-xs text-muted">
          {t("row.today", { amount: formatDuration(row.minutesToday) })} ·{" "}
          <span className={cn(row.weekLeftMin < 0 && "font-semibold text-warning")}>
            {row.weekLeftMin < 0
              ? t("row.weekOver", { amount: formatDuration(-row.weekLeftMin) })
              : t("row.weekLeft", { amount: formatDuration(row.weekLeftMin) })}
          </span>
        </div>
      )}
    </div>
  );
}
