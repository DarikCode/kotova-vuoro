import { MailCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Navigate, useSearchParams } from "react-router";
import { sendPasswordReset, sendSignInLink, signInWithPassword, useSession } from "@/app/session";
import { Wordmark } from "@/app/shell/Wordmark";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { errorText } from "@/i18n";
import { useI18n } from "@/i18n/useI18n";
import { isLocalStack, LOCAL_INBOX_URL } from "@/lib/config";
import { errorCode } from "@/lib/errors";
import { looksLikeEmail, normalizeEmail } from "@/lib/people";
import { homePath } from "@/lib/roles";

type Mode = "password" | "link";
/** What the "check your email" screen is about. */
type Sent = { email: string; kind: "link" | "reset" };

/**
 * Sign-in with email and password, or with an emailed link (which is also
 * how invited people sign in for the first time, before they have a password).
 */
export function LoginPage() {
  const { t, lang, toggleLang } = useI18n();
  const s = useSession();
  const [params] = useSearchParams();
  const [mode, setMode] = useState<Mode>("password");
  const [email, setEmail] = useState(params.get("email") ?? "");
  const [password, setPassword] = useState("");
  const [sent, setSent] = useState<Sent | null>(null);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});

  if (s.status === "ready") return <Navigate to={params.get("next") ?? homePath(s.current.roles)} replace />;

  /** The typed address, or null after showing why it can't be used. */
  function checkedEmail(message = t("login.invalidEmail")): string | null {
    const address = normalizeEmail(email);
    if (looksLikeEmail(address)) return address;
    setErrors({ email: message });
    return null;
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const address = checkedEmail();
    if (!address) return;
    if (mode === "password" && !password) {
      setErrors({ password: t("login.passwordRequired") });
      return;
    }
    setBusy(true);
    setErrors({});
    if (mode === "password") {
      // On success the session changes and this page redirects by itself.
      const { error } = await signInWithPassword(address, password);
      setBusy(false);
      if (error) setErrors({ password: errorText(t, errorCode(error)) });
      return;
    }
    const { error } = await sendSignInLink(address);
    setBusy(false);
    if (error) setErrors({ email: errorText(t, errorCode(error)) });
    else setSent({ email: address, kind: "link" });
  }

  async function forgot() {
    const address = checkedEmail(t("login.forgotNeedsEmail"));
    if (!address) return;
    setBusy(true);
    setErrors({});
    const { error } = await sendPasswordReset(address);
    setBusy(false);
    if (error) setErrors({ email: errorText(t, errorCode(error)) });
    else setSent({ email: address, kind: "reset" });
  }

  function switchMode(next: Mode) {
    setMode(next);
    setErrors({});
  }

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-[400px]">
        <div className="mb-8 flex items-center justify-between">
          <Wordmark />
          <Button variant="gray" size="sm" onClick={toggleLang} lang={lang === "fi" ? "en" : "fi"}>
            {t("lang.switch")}
          </Button>
        </div>

        {sent ? (
          <section aria-live="polite" className="flex flex-col items-center gap-4 rounded-3xl bg-bg px-6 py-8 text-center shadow-group">
            <span className="grid size-14 place-items-center rounded-full bg-accent-soft">
              <MailCheck className="size-7 text-accent" aria-hidden="true" />
            </span>
            <div>
              <h1 className="m-0 text-[22px] font-bold tracking-[-0.02em]">{t("login.sentTitle")}</h1>
              <p className="m-0 mt-2 text-[15px] text-muted">
                {sent.kind === "link" ? t("login.sentBody", { email: sent.email }) : t("login.resetSentBody", { email: sent.email })}
              </p>
            </div>
            {isLocalStack() ? (
              <Button variant="tinted" asChild>
                <a href={LOCAL_INBOX_URL} target="_blank" rel="noreferrer">
                  {t("login.devInbox")}
                </a>
              </Button>
            ) : null}
            <Button variant="plain" onClick={() => setSent(null)}>
              {t("login.otherEmail")}
            </Button>
          </section>
        ) : (
          <form onSubmit={submit} noValidate className="flex flex-col gap-5">
            <div>
              <h1 className="m-0 text-[34px] leading-[1.1] font-bold tracking-[-0.025em]">{t("login.title")}</h1>
              <p className="m-0 mt-2 text-[15px] text-muted">{mode === "password" ? t("login.lead") : t("login.linkLead")}</p>
            </div>
            <Field label={t("login.email")} error={errors.email} hint={t("login.onlyInvited")}>
              {(p) => (
                <Input
                  {...p}
                  type="email"
                  inputMode="email"
                  autoComplete="username"
                  autoFocus
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nimi@yritys.fi"
                />
              )}
            </Field>
            {mode === "password" ? (
              <div className="flex flex-col gap-1">
                <Field label={t("login.password")} error={errors.password}>
                  {(p) => (
                    <Input {...p} type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
                  )}
                </Field>
                <div className="flex justify-end">
                  <Button variant="plain" size="sm" onClick={() => void forgot()} disabled={busy}>
                    {t("login.forgot")}
                  </Button>
                </div>
              </div>
            ) : null}
            <Button type="submit" size="lg" disabled={busy}>
              {mode === "password" ? (busy ? t("login.signingIn") : t("login.signIn")) : busy ? t("login.sending") : t("login.submit")}
            </Button>
            <div className="flex flex-col items-center gap-2 text-center">
              <Button variant="plain" onClick={() => switchMode(mode === "password" ? "link" : "password")}>
                {mode === "password" ? t("login.useLink") : t("login.usePassword")}
              </Button>
              {mode === "password" ? <p className="m-0 text-[13px] text-muted">{t("login.firstTime")}</p> : null}
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
