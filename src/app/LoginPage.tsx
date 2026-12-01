import { ChevronRight, LogIn } from "lucide-react";
import { useId, useState } from "react";
import { signIn } from "@/app/session";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/useI18n";
import { Avatar } from "@/components/Avatar";
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from "@/lib/demoAccounts";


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
    <section className="mx-auto flex max-w-xl flex-col gap-5 pt-2 sm:pt-8">
      <div className="space-y-1.5">
        <h1 className="m-0 font-display text-[28px] leading-9 font-extrabold tracking-[-0.01em] text-brand">{t("login.title")}</h1>
        <p className="m-0 text-pretty text-muted">{t("login.lead")}</p>
      </div>

      <ul className="card m-0 list-none divide-y divide-line overflow-hidden p-0">
        {DEMO_ACCOUNTS.map((a) => (
          <li key={a.email}>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void login(a.email, DEMO_PASSWORD)}
              className="group flex min-h-16 w-full cursor-pointer items-center gap-3 border-0 bg-transparent px-4 py-3 text-left text-text transition-colors hover:bg-surface disabled:cursor-wait disabled:opacity-60"
            >
              <Avatar id={a.email} name={a.name} />
              <span className="min-w-0 flex-1">
                <span className="block font-display text-[15px] font-bold">
                  <span className="sr-only">{t("login.prefix")} </span>
                  {a.name}
                </span>
                <span className="block text-sm text-muted">{t(`role.${a.role}`)}</span>
              </span>
              <ChevronRight aria-hidden="true" className="size-4 text-muted transition-transform group-hover:translate-x-0.5" />
            </button>
          </li>
        ))}
      </ul>

      <p className="m-0 text-pretty text-sm text-muted">{t("login.tip")}</p>

      <details className="card">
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
