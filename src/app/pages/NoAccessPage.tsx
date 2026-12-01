import { signOut } from "@/app/session";
import { Wordmark } from "@/app/shell/Wordmark";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/useI18n";

export function NoAccessPage({ email }: { email: string }) {
  const { t } = useI18n();
  return (
    <div className="grid min-h-dvh place-items-center px-4">
      <div className="flex w-full max-w-[400px] flex-col gap-5">
        <Wordmark />
        <h1 className="m-0 text-[28px] font-bold tracking-[-0.02em]">{t("noAccess.title")}</h1>
        <p className="m-0 text-[15px] text-muted">{t("noAccess.body", { email })}</p>
        <Button variant="gray" size="lg" onClick={() => void signOut()}>
          {t("auth.signOut")}
        </Button>
      </div>
    </div>
  );
}
