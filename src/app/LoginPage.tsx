import { HardHat, LogIn, ShieldCheck, Sparkles } from "lucide-react";
import { useId, useState } from "react";
import { signIn } from "@/app/session";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/useI18n";
import { DEMO_ACCOUNTS, DEMO_PASSWORD, type Role } from "@/lib/demoAccounts";

const ICON: Record<Role, typeof HardHat> = { dispatcher: HardHat, supervisor: ShieldCheck, cleaner: Sparkles };

export function LoginPage() {
  const { t } = useI18n();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const emailId = useId();
  const passwordId = useId();

  const login = async (e: string, p: string) => {
    setBusy(e);
    setError(false);
    const ok = await signIn(e.trim(), p);
    if (!ok) setError(true);
    setBusy(null);
  };

  return (
    <section className="mx-auto max-w-2xl space-y-6">
      <div className="space-y-2">
        <h1 className="m-0 text-3xl font-extrabold text-brand">{t("login.title")}</h1>
        <p className="m-0 text-muted">{t("login.lead")}</p>
      </div>

      <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2">
        {DEMO_ACCOUNTS.map((a) => {
          const Icon = ICON[a.role];
          return (
            <li key={a.email}>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void login(a.email, DEMO_PASSWORD)}
                className="flex min-h-16 w-full cursor-pointer items-center gap-3 rounded-lg border bg-bg p-4 text-left text-text hover:border-brand-2 hover:bg-surface disabled:cursor-wait disabled:opacity-60"
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-planned-soft text-brand">
                  <Icon aria-hidden="true" className="size-5" />
                </span>
                <span className="min-w-0">
                  <span className="block font-semibold">{t("login.as", { name: a.name })}</span>
                  <span className="block text-sm text-muted">{t(`role.${a.role}`)}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <p className="m-0 rounded-md bg-planned-soft px-3 py-2 text-sm text-brand">{t("login.tip")}</p>

      <details className="rounded-lg border bg-surface">
        <summary className="flex min-h-11 cursor-pointer items-center px-4 text-sm font-semibold">{t("login.manual")}</summary>
        <form
          className="space-y-3 border-t p-4"
          onSubmit={(e) => {
            e.preventDefault();
            void login(email, password);
          }}
        >
          <div className="space-y-1">
            <label htmlFor={emailId} className="text-sm font-medium">
              {t("login.email")}
            </label>
            <input
              id={emailId}
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="block min-h-11 w-full rounded-md border bg-bg px-3 text-base text-text"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor={passwordId} className="text-sm font-medium">
              {t("login.password")}
            </label>
            <input
              id={passwordId}
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="block min-h-11 w-full rounded-md border bg-bg px-3 text-base text-text"
            />
          </div>
          <p className="m-0 text-xs text-muted">{t("login.passwordHint", { password: DEMO_PASSWORD })}</p>
          <Button type="submit" disabled={busy !== null} className="min-h-11">
            <LogIn aria-hidden="true" />
            {t("login.submit")}
          </Button>
        </form>
      </details>

      {error && (
        <p role="alert" className="m-0 rounded-md bg-danger-soft px-3 py-2 text-sm font-medium text-danger">
          {t("login.failed")}
        </p>
      )}
    </section>
  );
}
