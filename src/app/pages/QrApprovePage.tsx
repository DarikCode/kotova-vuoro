import { ShieldAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { useReadySession } from "@/app/session";
import { Wordmark } from "@/app/shell/Wordmark";
import { approveQr, qrInfo, rejectQr, type QrInfo } from "@/app/signIn";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/useI18n";
import { errorCode } from "@/lib/errors";
import { homePath } from "@/lib/roles";

/** "Chrome on Mac", from a browser's user agent; "?" when unknown. */
export function describeDevice(ua: string | null): string {
  if (!ua) return "?";
  const browser = /Edg\//.test(ua) ? "Edge" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : null;
  const os = /iPhone|iPad/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /Mac OS X/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows" : /Linux/.test(ua) ? "Linux" : null;
  return [browser, os].filter(Boolean).join(" · ") || "?";
}

type Outcome = "approved" | "rejected" | "wrong" | "expired" | "used" | "notFound";

/**
 * Opened by scanning the QR code on another screen. The signed-in person
 * confirms by picking the number that screen shows.
 */
export function QrApprovePage() {
  const { t } = useI18n();
  const s = useReadySession();
  const { id = "" } = useParams();
  const code = window.location.hash.replace(/^#/, "");
  const [info, setInfo] = useState<QrInfo | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    qrInfo(id, code)
      .then((i) => {
        setInfo(i);
        if (i.status === "expired") setOutcome("expired");
        else if (i.status === "used" || i.status === "approved") setOutcome("used");
        else if (i.status === "rejected") setOutcome("rejected");
      })
      .catch(() => setOutcome("notFound"));
  }, [id, code]);

  async function pick(n: number) {
    setBusy(true);
    try {
      await approveQr(id, code, n);
      const after = await qrInfo(id, code);
      setOutcome(after.status === "approved" ? "approved" : "wrong");
    } catch (e) {
      setOutcome(errorCode(e) === "not_open" ? "expired" : "notFound");
    }
    setBusy(false);
  }

  async function reject() {
    setBusy(true);
    await rejectQr(id, code).catch(() => undefined);
    setOutcome("rejected");
    setBusy(false);
  }

  const message: Record<Outcome, string> = {
    approved: t("qr.approved"),
    rejected: t("qr.rejected"),
    wrong: t("qr.wrong"),
    expired: t("qr.expired"),
    used: t("qr.used"),
    notFound: t("qr.notFound"),
  };

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <div className="flex w-full max-w-[400px] flex-col gap-5">
        <Wordmark />
        <h1 className="m-0 text-[28px] leading-[1.15] font-bold tracking-[-0.025em]">{t("qr.title")}</h1>

        {outcome ? (
          <>
            <p role="status" className="m-0 text-[17px]">
              {message[outcome]}
            </p>
            <Button asChild variant="tinted" size="lg">
              <Link to={homePath(s.current.roles)}>{t("qr.home")}</Link>
            </Button>
          </>
        ) : info ? (
          <>
            <p className="m-0 text-[15px] text-muted">{t("qr.lead", { email: s.profile.email })}</p>
            <p className="m-0 text-[15px]">{t("qr.device", { device: describeDevice(info.userAgent) })}</p>
            <p className="m-0 flex gap-2.5 rounded-xl bg-warning-soft px-3.5 py-3 text-sm text-warning">
              <ShieldAlert className="size-5 shrink-0" aria-hidden="true" />
              {t("qr.warning")}
            </p>
            <p className="m-0 text-[15px] font-semibold">{t("qr.pick")}</p>
            <div className="grid grid-cols-3 gap-3">
              {info.choices.map((n) => (
                <Button
                  key={n}
                  variant="gray"
                  className="h-20 text-[32px] font-bold tabular"
                  aria-label={t("qr.pickAria", { number: n })}
                  disabled={busy}
                  onClick={() => void pick(n)}
                >
                  {n}
                </Button>
              ))}
            </div>
            <Button variant="destructive-tinted" size="lg" disabled={busy} onClick={() => void reject()}>
              {t("qr.reject")}
            </Button>
          </>
        ) : (
          <p className="m-0 text-muted">{t("common.loading")}</p>
        )}
      </div>
    </div>
  );
}
