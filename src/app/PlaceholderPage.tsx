import { useI18n } from "@/i18n/useI18n";
import type { MessageKey } from "@/i18n";

export function PlaceholderPage({ titleKey, step }: { titleKey: MessageKey; step?: number }) {
  const { t } = useI18n();
  return (
    <section className="space-y-2">
      <h1 className="m-0 text-3xl font-extrabold text-brand">{t(titleKey)}</h1>
      <p className="m-0 text-muted">{step ? t("page.comingInStep", { step }) : t("page.notFoundHint")}</p>
    </section>
  );
}
