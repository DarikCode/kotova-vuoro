import { Eye, EyeOff, MailCheck, QrCode, ScanFace } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Navigate, useSearchParams } from "react-router";
import { renderSVG } from "uqr";
import { sendPasswordReset, sendSignInLink, signInWithPassword, useSession } from "@/app/session";
import { passkeysSupported, pollQrSignIn, signInWithPasskey, signInWithPhone, startQrSignIn, type QrStart } from "@/app/signIn";
import { Wordmark } from "@/app/shell/Wordmark";
import { errorText } from "@/i18n";
import { useI18n } from "@/i18n/useI18n";
import { isLocalStack, LOCAL_INBOX_URL } from "@/lib/config";
import { errorCode } from "@/lib/errors";
import { looksLikeEmail, normalizeEmail } from "@/lib/people";
import { normalizePhone } from "@/lib/phone";
import { homePath } from "@/lib/roles";
import { cn } from "@/lib/utils";

type Method = "email" | "phone";
type View = "password" | "link" | "qr";
/** What the "check your email" screen is about. */
type Sent = { email: string; kind: "link" | "reset" };

/**
 * The sign-in screen: email or phone number with a password, an emailed
 * link, Face ID / Touch ID (passkeys) or a QR code approved on a phone.
 * Dark and glassy, unlike the rest of the app, so it reads as the door.
 */
export function LoginPage() {
  const { t, lang, toggleLang } = useI18n();
  const s = useSession();
  const [params] = useSearchParams();
  const [method, setMethod] = useState<Method>("email");
  const [view, setView] = useState<View>("password");
  const [email, setEmail] = useState(params.get("email") ?? "");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [sent, setSent] = useState<Sent | null>(null);
  const [busy, setBusy] = useState<null | "submit" | "passkey" | "forgot">(null);
  const [errors, setErrors] = useState<{ email?: string; phone?: string; password?: string; form?: string }>({});
  const passkeys = passkeysSupported();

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
    if (view === "link") {
      const address = checkedEmail();
      if (!address) return;
      setBusy("submit");
      setErrors({});
      const { error } = await sendSignInLink(address);
      setBusy(null);
      if (error) setErrors({ email: errorText(t, errorCode(error)) });
      else setSent({ email: address, kind: "link" });
      return;
    }
    const address = method === "email" ? checkedEmail() : null;
    const number = method === "phone" ? normalizePhone(phone) : null;
    if (method === "email" && !address) return;
    if (method === "phone" && !number) return setErrors({ phone: t("login.invalidPhone") });
    if (!password) return setErrors({ password: t("login.passwordRequired") });
    setBusy("submit");
    setErrors({});
    // On success the session changes and this page redirects by itself.
    try {
      if (method === "phone") await signInWithPhone(number!, password);
      else {
        const { error } = await signInWithPassword(address!, password);
        if (error) throw error;
      }
    } catch (err) {
      const code = errorCode(err);
      setErrors({ password: method === "phone" && code === "invalid_credentials" ? t("login.phoneWrong") : errorText(t, code) });
    }
    setBusy(null);
  }

  async function forgot() {
    if (method === "phone") {
      setMethod("email");
      setErrors({ email: t("login.forgotNeedsEmail") });
      return;
    }
    const address = checkedEmail(t("login.forgotNeedsEmail"));
    if (!address) return;
    setBusy("forgot");
    setErrors({});
    const { error } = await sendPasswordReset(address);
    setBusy(null);
    if (error) setErrors({ email: errorText(t, errorCode(error)) });
    else setSent({ email: address, kind: "reset" });
  }

  async function passkey() {
    setBusy("passkey");
    setErrors({});
    try {
      await signInWithPasskey();
    } catch (err) {
      setErrors({ form: errorText(t, errorCode(err)) });
    }
    setBusy(null);
  }

  function go(next: View) {
    setView(next);
    setErrors({});
  }

  return (
    <div className="relative min-h-dvh overflow-hidden bg-[#0a0c18] text-white [color-scheme:dark]">
      <Backdrop />
      <main className="relative grid min-h-dvh place-items-center px-4 py-6">
        <div className="w-full max-w-[440px] rounded-[24px] border border-white/[0.14] bg-[#171a29]/70 px-6 py-7 shadow-[0_30px_80px_rgb(0_0_0/0.5)] backdrop-blur-xl sm:px-10 sm:py-7">
          <div className="mb-5 flex items-center justify-between">
            <Wordmark />
            <button
              type="button"
              onClick={toggleLang}
              lang={lang === "fi" ? "en" : "fi"}
              className="rounded-full bg-white/10 px-3.5 py-1.5 text-[13px] font-medium text-white/90 transition-colors hover:bg-white/15"
            >
              {t("lang.switch")}
            </button>
          </div>

          {sent ? (
            <section aria-live="polite" className="flex flex-col items-center gap-4 text-center">
              <span className="grid size-14 place-items-center rounded-full bg-white/10">
                <MailCheck className="size-7 text-[#9db1ff]" aria-hidden="true" />
              </span>
              <div>
                <h1 className="m-0 text-[24px] font-bold tracking-[-0.02em]">{t("login.sentTitle")}</h1>
                <p className="m-0 mt-2 text-[15px] text-white/70">
                  {sent.kind === "link" ? t("login.sentBody", { email: sent.email }) : t("login.resetSentBody", { email: sent.email })}
                </p>
              </div>
              {isLocalStack() ? (
                <a href={LOCAL_INBOX_URL} target="_blank" rel="noreferrer" className={outline}>
                  {t("login.devInbox")}
                </a>
              ) : null}
              <button type="button" className={textButton} onClick={() => setSent(null)}>
                {t("login.otherEmail")}
              </button>
            </section>
          ) : view === "qr" ? (
            <QrPanel onBack={() => go("password")} />
          ) : (
            <form onSubmit={submit} noValidate className="flex flex-col gap-2.5">
              <div className="mb-1">
                <h1 className="m-0 text-[32px] leading-[1.08] font-bold tracking-[-0.025em]">{t("login.title")}</h1>
                <p className="m-0 mt-2 text-[15px] text-white/70">{view === "link" ? t("login.linkLead") : t("login.lead")}</p>
              </div>

              {view === "password" ? (
                <div role="radiogroup" aria-label={t("login.method")} className="grid grid-cols-2 rounded-full bg-white/[0.07] p-1">
                  {(["email", "phone"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      role="radio"
                      aria-checked={method === m}
                      onClick={() => {
                        setMethod(m);
                        setErrors({});
                      }}
                      className={cn(
                        "h-8 rounded-full text-[15px] transition-colors",
                        method === m ? "bg-[#0d0f1a] font-semibold text-white shadow-[0_1px_2px_rgb(0_0_0/0.4)]" : "text-white/70 hover:text-white",
                      )}
                    >
                      {m === "email" ? t("login.tabEmail") : t("login.tabPhone")}
                    </button>
                  ))}
                </div>
              ) : null}

              {method === "email" || view === "link" ? (
                <DarkField label={t("login.email")} error={errors.email} hint={t("login.onlyInvited")}>
                  {(p) => (
                    <input
                      {...p}
                      type="email"
                      inputMode="email"
                      autoComplete="username"
                      autoFocus
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="nimi@yritys.fi"
                      className={input}
                    />
                  )}
                </DarkField>
              ) : (
                <DarkField label={t("login.phone")} error={errors.phone} hint={t("login.phoneHint")}>
                  {(p) => (
                    <input
                      {...p}
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      autoFocus
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="040 123 4567"
                      className={input}
                    />
                  )}
                </DarkField>
              )}

              {view === "password" ? (
                <div className="flex flex-col gap-1">
                  <DarkField label={t("login.password")} error={errors.password}>
                    {(p) => (
                      <div className="relative">
                        <input
                          {...p}
                          type={showPassword ? "text" : "password"}
                          autoComplete="current-password"
                          required
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          className={cn(input, "pr-12")}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          aria-label={showPassword ? t("login.hidePassword") : t("login.showPassword")}
                          aria-pressed={showPassword}
                          className="absolute top-1/2 right-1 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-white/70 hover:bg-white/10 hover:text-white"
                        >
                          {showPassword ? <Eye className="size-[18px]" aria-hidden="true" /> : <EyeOff className="size-[18px]" aria-hidden="true" />}
                        </button>
                      </div>
                    )}
                  </DarkField>
                  <div className="flex justify-end">
                    <button type="button" className={cn(textButton, "py-0.5 text-[13px]")} onClick={() => void forgot()} disabled={busy !== null}>
                      {t("login.forgot")}
                    </button>
                  </div>
                </div>
              ) : null}

              <button
                type="submit"
                disabled={busy !== null}
                className="mt-1 h-10 rounded-full bg-[#2848d8] text-[16px] font-semibold text-white shadow-[0_8px_24px_rgb(40_72_216/0.35)] transition-colors hover:bg-[#3355e6] disabled:opacity-60"
              >
                {view === "link"
                  ? busy === "submit"
                    ? t("login.sending")
                    : t("login.submit")
                  : busy === "submit"
                    ? t("login.signingIn")
                    : t("login.signIn")}
              </button>

              <button type="button" className={textButton} onClick={() => go(view === "link" ? "password" : "link")}>
                {view === "link" ? t("login.usePassword") : t("login.useLink")}
              </button>

              {view === "password" ? (
                <div className="flex flex-col gap-2">
                  {passkeys ? (
                    <button type="button" className={outline} onClick={() => void passkey()} disabled={busy !== null}>
                      <ScanFace className="size-5" aria-hidden="true" />
                      {busy === "passkey" ? t("login.passkeyBusy") : t("login.passkey")}
                    </button>
                  ) : null}
                  <button type="button" className={outline} onClick={() => go("qr")} disabled={busy !== null}>
                    <QrCode className="size-5" aria-hidden="true" />
                    {t("login.qr")}
                  </button>
                </div>
              ) : null}

              {errors.form ? (
                <p role="alert" className="m-0 rounded-xl bg-[#ff6b6b]/15 px-3.5 py-2.5 text-sm text-[#ffb3b3]">
                  {errors.form}
                </p>
              ) : null}

              <div className="flex flex-col gap-1.5 text-center text-[13px] text-white/70">
                {view === "password" ? <p className="m-0">{t("login.firstTime")}</p> : null}
                <p className="m-0">{t("login.help")}</p>
              </div>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}

const input =
  "h-10 w-full rounded-xl border border-white/[0.16] bg-white/[0.05] px-3.5 text-[16px] text-white outline-none transition-[border-color,box-shadow] placeholder:text-white/45 focus:border-[#7d95ff] focus:shadow-[0_0_0_3px_rgb(125_149_255/0.25)] aria-invalid:border-[#ff8a8a]";
const outline =
  "flex min-h-10 w-full items-center justify-center gap-2.5 rounded-full border border-white/25 px-5 py-1.5 text-center text-[16px] leading-tight font-medium text-white no-underline transition-colors hover:bg-white/[0.06] disabled:opacity-60";
const textButton = "rounded-md px-1 py-1 text-[15px] font-medium text-white/85 hover:text-white disabled:opacity-60";

function DarkField({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: (props: { id: string; "aria-describedby"?: string; "aria-invalid"?: boolean }) => ReactNode;
}) {
  const id = useId();
  const noteId = `${id}-note`;
  const note = error || hint;
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="px-1 text-[13px] font-medium text-white/85">
        {label}
      </label>
      {children({ id, ...(note ? { "aria-describedby": noteId } : {}), ...(error ? { "aria-invalid": true } : {}) })}
      {note ? (
        <p id={noteId} role={error ? "alert" : undefined} className={cn("m-0 px-1 text-[13px]", error ? "text-[#ffb3b3]" : "text-white/65")}>
          {note}
        </p>
      ) : null}
    </div>
  );
}

/** Soft coloured light behind the glass card. */
function Backdrop() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0">
      <div className="absolute -top-48 -left-40 size-[620px] rounded-full bg-[#5a2bd9]/60 blur-[140px]" />
      <div className="absolute -bottom-56 left-[4%] size-[560px] rounded-full bg-[#b3134f]/40 blur-[150px]" />
      <div className="absolute -right-48 -bottom-48 size-[640px] rounded-full bg-[#0b86ad]/45 blur-[150px]" />
    </div>
  );
}

/**
 * Shows a QR code for a phone that is already signed in, then waits for it
 * to approve. The phone must pick the number shown here.
 */
function QrPanel({ onBack }: { onBack: () => void }) {
  const { t } = useI18n();
  const [qr, setQr] = useState<QrStart | null>(null);
  const [status, setStatus] = useState<"starting" | "pending" | "approved" | "rejected" | "expired" | "error">("starting");
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    let timer: number | undefined;
    let current: QrStart | null = null;
    setStatus("starting");
    setQr(null);
    startQrSignIn()
      .then((q) => {
        if (!alive.current) return;
        current = q;
        setQr(q);
        setStatus("pending");
        const ends = Date.now() + q.expiresInSeconds * 1000;
        const tick = async () => {
          if (!alive.current || !current) return;
          try {
            const r = await pollQrSignIn(current);
            if (!alive.current) return;
            if (r === "approved" || r === "rejected" || r === "expired") return setStatus(r);
          } catch {
            // a dropped poll is retried on the next tick
          }
          if (Date.now() > ends) return setStatus("expired");
          timer = window.setTimeout(() => void tick(), 2000);
        };
        timer = window.setTimeout(() => void tick(), 2000);
      })
      .catch((e: unknown) => {
        if (!alive.current) return;
        setError(errorText(t, errorCode(e)));
        setStatus("error");
      });
    return () => {
      alive.current = false;
      window.clearTimeout(timer);
    };
  }, [attempt, t]);

  const svg = qr ? renderSVG(qr.url, { border: 2, whiteColor: "#ffffff", blackColor: "#0a0c18" }) : null;

  return (
    <section className="flex flex-col gap-4" aria-labelledby="qr-title">
      <div>
        <h1 id="qr-title" className="m-0 text-[28px] leading-[1.1] font-bold tracking-[-0.025em]">
          {t("login.qrTitle")}
        </h1>
        <p className="m-0 mt-2 text-[15px] text-white/70">{t("login.qrSteps")}</p>
      </div>

      <div className="flex items-center gap-4">
        <div
          role="img"
          aria-label={t("login.qrImage")}
          className={cn("size-[176px] shrink-0 overflow-hidden rounded-2xl bg-white p-1.5 [&_svg]:size-full", status !== "pending" && "opacity-30")}
          // The SVG comes from our own encoder, built from the server's sign-in address.
          dangerouslySetInnerHTML={svg ? { __html: svg } : undefined}
        />
        <div className="flex flex-col items-center gap-1">
          <span className="text-[56px] leading-none font-bold tracking-[-0.03em] tabular" data-testid="qr-number">
            {qr ? qr.number : "··"}
          </span>
        </div>
      </div>

      <p aria-live="polite" className={cn("m-0 text-[15px]", status === "rejected" || status === "error" ? "text-[#ffb3b3]" : "text-white/80")}>
        {status === "pending" || status === "starting"
          ? t("login.qrWaiting")
          : status === "approved"
            ? t("login.qrApproved")
            : status === "rejected"
              ? t("login.qrRejected")
              : status === "expired"
                ? t("login.qrExpired")
                : error}
      </p>

      {status === "expired" || status === "rejected" || status === "error" ? (
        <button
          type="button"
          onClick={() => setAttempt((a) => a + 1)}
          className="h-12 rounded-full bg-[#2848d8] text-[17px] font-semibold text-white hover:bg-[#3355e6]"
        >
          {t("login.qrNew")}
        </button>
      ) : null}
      <button type="button" className={textButton} onClick={onBack}>
        {t("login.back")}
      </button>
    </section>
  );
}
