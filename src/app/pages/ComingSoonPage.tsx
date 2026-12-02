import { Hammer } from "lucide-react";
import { LargeTitle } from "@/components/ui/card";
import type { MessageKey } from "@/i18n";
import { useI18n } from "@/i18n/useI18n";

/** Honest placeholder for parts that later phases build. */
export function ComingSoonPage({ titleKey, phase }: { titleKey: MessageKey; phase: number }) {
  const { t } = useI18n();
  return (
    <div className="flex flex-col gap-6">
      <LargeTitle title={t(titleKey)} />
      <div className="flex items-center gap-4 rounded-2xl bg-bg p-5 shadow-group">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent-soft">
          <Hammer className="size-5 text-accent" aria-hidden="true" />
        </span>
        <div>
          <div className="text-[15px] font-semibold">{t("soon.title")}</div>
          <div className="text-sm text-muted">{t("soon.body", { phase })}</div>
        </div>
      </div>
    </div>
  );
}
