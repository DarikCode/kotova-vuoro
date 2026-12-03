import { useNavigate } from "react-router";
import { PasswordForm } from "@/app/pages/PasswordForm";
import { useReadySession } from "@/app/session";
import { Wordmark } from "@/app/shell/Wordmark";
import { showToast } from "@/components/Toast";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/useI18n";
import { homePath } from "@/lib/roles";

/** Where a password-reset link lands: the person is signed in and picks a new password. */
export function SetPasswordPage() {
  const { t } = useI18n();
  const s = useReadySession();
  const navigate = useNavigate();
  const home = homePath(s.current.roles);

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <div className="flex w-full max-w-[400px] flex-col gap-5">
        <div className="mb-3">
          <Wordmark />
        </div>
        <div>
          <h1 className="m-0 text-[28px] leading-[1.15] font-bold tracking-[-0.025em]">{t("setPassword.title")}</h1>
          <p className="m-0 mt-2 text-[15px] text-muted">{t("setPassword.lead", { email: s.profile.email })}</p>
        </div>
        <PasswordForm
          size="lg"
          onSaved={() => {
            showToast(t("password.saved"));
            void navigate(home, { replace: true });
          }}
        />
        <Button variant="plain" onClick={() => void navigate(home, { replace: true })}>
          {t("setPassword.skip")}
        </Button>
      </div>
    </div>
  );
}
