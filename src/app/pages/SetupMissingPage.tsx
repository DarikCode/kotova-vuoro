import { Wordmark } from "@/app/shell/Wordmark";
import { useI18n } from "@/i18n/useI18n";

export function SetupMissingPage() {
  const { t } = useI18n();
  return (
    <div className="grid min-h-dvh place-items-center px-4">
      <div className="flex w-full max-w-[440px] flex-col gap-4">
        <Wordmark />
        <h1 className="m-0 text-[28px] font-bold tracking-[-0.02em]">{t("setup.missingTitle")}</h1>
        <p className="m-0 text-[15px] text-muted">{t("setup.missingBody")}</p>
      </div>
    </div>
  );
}
