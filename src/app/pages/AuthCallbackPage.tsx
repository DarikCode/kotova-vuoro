import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router";
import { useSession } from "@/app/session";
import { FullPageSpinner } from "@/app/shell/guards";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/useI18n";
import { callbackError } from "@/lib/errors";
import { homePath } from "@/lib/roles";

/** Where to go after signing in (?next=/set-password after a reset link); only paths inside the app. */
function nextPath(): string | null {
  const next = new URLSearchParams(window.location.search).get("next");
  return next && next.startsWith("/") && !next.startsWith("//") ? next : null;
}

const FAILURE_TEXT = { notInvited: "auth.notInvited", cancelled: "auth.cancelled", failed: "auth.linkFailed" } as const;

/**
 * Where the sign-in link, and Google or X, land. The Supabase client exchanges the ?code for
 * a session by itself; this page waits for that and moves on, or explains
 * that the link no longer works.
 */
export function AuthCallbackPage() {
  const { t } = useI18n();
  const s = useSession();
  const [failed, setFailed] = useState<"notInvited" | "cancelled" | "failed" | null>(() =>
    callbackError(window.location.search, window.location.hash),
  );

  // If no session appears shortly, the link was expired, already used or
  // opened in a different browser than the one that asked for it.
  useEffect(() => {
    if (s.status !== "signedOut") return;
    const timer = window.setTimeout(() => setFailed((f) => f ?? "failed"), 4000);
    return () => window.clearTimeout(timer);
  }, [s.status]);

  if (s.status === "ready") return <Navigate to={nextPath() ?? homePath(s.current.roles)} replace />;
  if (s.status === "noAccess") return <Navigate to="/" replace />;
  if (!failed) return <FullPageSpinner />;

  return (
    <div className="grid min-h-dvh place-items-center px-4">
      <div className="flex max-w-sm flex-col items-center gap-4 text-center">
        <p className="m-0 text-[17px]">{t(FAILURE_TEXT[failed])}</p>
        <Button asChild>
          <Link to="/login">{t("auth.backToLogin")}</Link>
        </Button>
      </div>
    </div>
  );
}
