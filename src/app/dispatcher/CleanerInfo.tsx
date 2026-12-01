import { Avatar } from "@/components/Avatar";
import { useI18n } from "@/i18n/useI18n";
import { formatDuration } from "@/i18n";
import type { CleanerRow } from "@/lib/board";
import { cn } from "@/lib/utils";

/** Name, sick badge and hours for one cleaner. */
export function CleanerInfo({ row }: { row: CleanerRow }) {
  const { t } = useI18n();
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <Avatar id={row.cleaner.id} name={row.cleaner.name} muted={row.sick} />
      <div className="min-w-0">
      <div className="flex items-center gap-2">
        <span className={cn("truncate font-display text-[15px] font-bold", row.sick && "text-muted")}>
          {row.cleaner.name}
        </span>
        {row.sick && (
          <span className="shrink-0 rounded-sm bg-danger-soft px-1.5 py-px text-[11px] font-semibold text-danger">
            {t("row.sick")}
          </span>
        )}
      </div>
      {!row.sick && (
        <div className="line-clamp-2 text-[11px] leading-4 text-muted tabular">
          {t("row.today", { amount: formatDuration(row.minutesToday) })} ·{" "}
          <span className={cn(row.weekLeftMin < 0 && "font-semibold text-warning")}>
            {row.weekLeftMin < 0
              ? t("row.weekOver", { amount: formatDuration(-row.weekLeftMin) })
              : t("row.weekLeft", { amount: formatDuration(row.weekLeftMin) })}
          </span>
        </div>
      )}
      </div>
    </div>
  );
}
