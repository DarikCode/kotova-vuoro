import { MoreVertical, Thermometer } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/animate-ui/components/radix/dropdown-menu";
import { useI18n } from "@/i18n/useI18n";
import type { Cleaner } from "@/lib/types";

export function CleanerMenu({
  cleaner,
  sick,
  onReportSick,
}: {
  cleaner: Cleaner;
  sick: boolean;
  onReportSick: (c: Cleaner) => void;
}) {
  const { t } = useI18n();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={t("row.menu", { name: cleaner.name })}
        className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-md border-0 bg-transparent text-muted hover:bg-surface-2 hover:text-text"
      >
        <MoreVertical aria-hidden="true" className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-56">
        <DropdownMenuItem
          disabled={sick}
          onSelect={() => onReportSick(cleaner)}
          className="min-h-11 cursor-pointer text-danger"
        >
          <Thermometer aria-hidden="true" className="size-4" />
          {sick ? t("row.alreadySick") : t("row.reportSick")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
