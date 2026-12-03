import { Eye, EyeOff, MailCheck, QrCode, ScanFace } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Navigate, useSearchParams } from "react-router";
import { renderSVG } from "uqr";
import { sendPasswordReset, sendSignInLink, signInWithPassword, useSession } from "@/app/session";
import {
  passkeysSupported,
  pollQrSignIn,
  signInWithPasskey,
  signInWithPhone,
  signInWithProvider,
  startQrSignIn,
  OAUTH_PROVIDERS,
  useOAuthProviders,
  type OAuthProvider,
  type QrStart,
} from "@/app/signIn";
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
  const [busy, setBusy] = useState<null | "submit" | "passkey" | "forgot" | OAuthProvider>(null);
  const [errors, setErrors] = useState<{ email?: string; phone?: string; password?: string; form?: string }>({});
  const passkeys = passkeysSupported();
  // Google and X always show; until they are switched on in Supabase a click only says they are coming.
  const enabled = useOAuthProviders().data ?? [];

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

  async function provider(p: OAuthProvider) {
    if (!enabled.includes(p)) {
      setErrors({ form: t(p === "google" ? "login.googleSoon" : "login.xSoon") });
      return;
    }
    setBusy(p);
    setErrors({});
    try {
      await signInWithProvider(p, params.get("next"));
      // The browser is on its way to Google or X; leave the button busy.
    } catch (err) {
      setErrors({ form: errorText(t, errorCode(err)) });
      setBusy(null);
    }
  }

  function go(next: View) {
    setView(next);
    setErrors({});
  }

  return (
    <div className="relative min-h-dvh overflow-hidden bg-[#0a0c18] text-white [color-scheme:dark]">
      <Backdrop />
      <main className="relative grid min-h-dvh place-items-center px-4 py-16">
        <button
          type="button"
          onClick={toggleLang}
          lang={lang === "fi" ? "en" : "fi"}
          className="absolute top-4 right-4 rounded-full bg-white/10 px-3.5 py-1.5 text-[13px] font-medium text-white/85 backdrop-blur-md transition-colors hover:bg-white/15"
        >
          {t("lang.switch")}
        </button>
        <div className="w-full max-w-[440px] rounded-[36px] border border-white/[0.14] bg-[#171a29]/70 px-6 py-7 shadow-[0_30px_80px_rgb(0_0_0/0.5)] backdrop-blur-xl sm:px-10 sm:py-7">
          <div className="mb-6 flex justify-center">
            <Wordmark />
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
            <form onSubmit={submit} noValidate className="flex flex-col gap-3">
              <h1 className="m-0 mb-2 text-center text-[26px] leading-[1.15] font-bold tracking-[-0.02em] text-balance">{t("login.title")}</h1>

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
                        "h-10 rounded-full text-[15px] transition-colors",
                        method === m ? "bg-[#0d0f1a] font-semibold text-white shadow-[0_1px_2px_rgb(0_0_0/0.4)]" : "text-white/70 hover:text-white",
                      )}
                    >
                      {m === "email" ? t("login.tabEmail") : t("login.tabPhone")}
                    </button>
                  ))}
                </div>
              ) : null}

              {method === "email" || view === "link" ? (
                <DarkField label={t("login.email")} error={errors.email}>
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
                      placeholder={t("login.email")}
                      className={input}
                    />
                  )}
                </DarkField>
              ) : (
                <DarkField label={t("login.phone")} error={errors.phone}>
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
                      placeholder={t("login.phone")}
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
                          placeholder={t("login.password")}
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
                    <button type="button" className={cn(textButton, "py-0.5 text-[13px] text-white/65")} onClick={() => void forgot()} disabled={busy !== null}>
                      {t("login.forgot")}
                    </button>
                  </div>
                </div>
              ) : null}

              {view === "password" ? (
                <div className="flex justify-center gap-16 py-1">
                  {OAUTH_PROVIDERS.map((p) => (
                    <button
                      key={p}
                      type="button"
                      aria-label={t(p === "google" ? "login.withGoogle" : "login.withX")}
                      title={t(p === "google" ? "login.withGoogle" : "login.withX")}
                      onClick={() => void provider(p)}
                      disabled={busy !== null}
                      className="grid size-12 place-items-center rounded-full transition-colors hover:bg-white/10 disabled:opacity-60"
                    >
                      {p === "google" ? <GoogleMark /> : <XMark />}
                    </button>
                  ))}
                </div>
              ) : null}

              <button
                type="submit"
                disabled={busy !== null}
                className="mt-1 h-12 rounded-full bg-[#2848d8] text-[16px] font-semibold text-white shadow-[0_8px_24px_rgb(40_72_216/0.35)] transition-colors hover:bg-[#3355e6] disabled:opacity-60"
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
                <p role="alert" className="m-0 rounded-[18px] bg-[#ff6b6b]/15 px-3.5 py-2.5 text-sm text-[#ffb3b3]">
                  {errors.form}
                </p>
              ) : null}

            </form>
          )}
        </div>
      </main>
    </div>
  );
}

const input =
  "h-12 w-full rounded-[18px] border border-white/[0.16] bg-white/[0.05] px-3.5 text-[16px] text-white outline-none transition-[border-color,box-shadow] placeholder:text-white/45 focus:border-[#7d95ff] focus:shadow-[0_0_0_3px_rgb(125_149_255/0.25)] aria-invalid:border-[#ff8a8a]";
const outline =
  "flex min-h-12 w-full items-center justify-center gap-2.5 rounded-full border border-white/25 px-5 py-1.5 text-center text-[16px] leading-tight font-medium text-white no-underline transition-colors hover:bg-white/[0.06] disabled:opacity-60";
const textButton = "rounded-md px-1 py-1 text-[15px] font-medium text-white/85 hover:text-white disabled:opacity-60";

function DarkField({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: (props: { id: string; "aria-describedby"?: string; "aria-invalid"?: boolean }) => ReactNode;
}) {
  const id = useId();
  const noteId = `${id}-note`;
  const note = error;
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      {children({ id, ...(note ? { "aria-describedby": noteId } : {}), ...(error ? { "aria-invalid": true } : {}) })}
      {note ? (
        <p id={noteId} role="alert" className="m-0 px-1 text-[13px] text-[#ffb3b3]">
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

/** Google's "G", in its own colours, as Google asks for sign-in buttons. */
function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" className="size-6" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

/** X's mark, in white on the dark card. */
function XMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-[22px] fill-current" aria-hidden="true">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}
