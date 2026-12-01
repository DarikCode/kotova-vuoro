import { MailCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Navigate, useSearchParams } from "react-router";
import { sendSignInLink, useSession } from "@/app/session";
import { Wordmark } from "@/app/shell/Wordmark";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { errorText } from "@/i18n";
import { useI18n } from "@/i18n/useI18n";
import { isLocalStack, LOCAL_INBOX_URL } from "@/lib/config";
import { errorCode } from "@/lib/errors";
import { looksLikeEmail, normalizeEmail } from "@/lib/people";
import { homePath } from "@/lib/roles";

export function LoginPage() {
  const { t, lang, toggleLang } = useI18n();
  const s = useSession();
  const [params] = useSearchParams();
  const [email, setEmail] = useState(params.get("email") ?? "");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (s.status === "ready") return <Navigate to={params.get("next") ?? homePath(s.current.roles)} replace />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    const address = normalizeEmail(email);
    if (!looksLikeEmail(address)) {
      setError(t("login.invalidEmail"));
      return;
    }
    setSending(true);
    setError(null);
    const { error: err } = await sendSignInLink(address);
    setSending(false);
    if (err) setError(errorText(t, errorCode(err)));
    else setSentTo(address);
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

        {sentTo ? (
          <section aria-live="polite" className="flex flex-col items-center gap-4 rounded-3xl bg-bg px-6 py-8 text-center shadow-group">
            <span className="grid size-14 place-items-center rounded-full bg-accent-soft">
              <MailCheck className="size-7 text-accent" aria-hidden="true" />
            </span>
            <div>
              <h1 className="m-0 text-[22px] font-bold tracking-[-0.02em]">{t("login.sentTitle")}</h1>
              <p className="m-0 mt-2 text-[15px] text-muted">{t("login.sentBody", { email: sentTo })}</p>
            </div>
            {isLocalStack() ? (
              <Button variant="tinted" asChild>
                <a href={LOCAL_INBOX_URL} target="_blank" rel="noreferrer">
                  {t("login.devInbox")}
                </a>
              </Button>
            ) : null}
            <Button variant="plain" onClick={() => setSentTo(null)}>
              {t("login.otherEmail")}
            </Button>
          </section>
        ) : (
          <form onSubmit={submit} noValidate className="flex flex-col gap-5">
            <div>
              <h1 className="m-0 text-[34px] leading-[1.1] font-bold tracking-[-0.025em]">{t("login.title")}</h1>
              <p className="m-0 mt-2 text-[15px] text-muted">{t("login.lead")}</p>
            </div>
            <Field label={t("login.email")} error={error} hint={t("login.onlyInvited")}>
              {(p) => (
                <Input
                  {...p}
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  autoFocus
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nimi@yritys.fi"
                />
              )}
            </Field>
            <Button type="submit" size="lg" disabled={sending}>
              {sending ? t("login.sending") : t("login.submit")}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
