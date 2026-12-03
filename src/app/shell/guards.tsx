import type { ReactNode } from "react";
import { useEffect } from "react";
import { Navigate, Outlet, useLocation } from "react-router";
import { useSession } from "@/app/session";
import { NoAccessPage } from "@/app/pages/NoAccessPage";
import { SetupMissingPage } from "@/app/pages/SetupMissingPage";
import { ToastHost } from "@/components/Toast";
import { useI18n } from "@/i18n/useI18n";
import { homePath, isOfficeUser } from "@/lib/roles";

/** Top of every page: keeps <html lang> in step and hosts the toast area. */
export function Root() {
  const { lang } = useI18n();
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  return (
    <>
      <Outlet />
      <ToastHost />
    </>
  );
}

export function FullPageSpinner() {
  const { t } = useI18n();
  return (
    <div className="grid min-h-dvh place-items-center" role="status">
      <span className="size-7 animate-spin rounded-full border-[2.5px] border-accent-soft-2 border-t-accent" aria-hidden="true" />
      <span className="sr-only">{t("common.loading")}</span>
    </div>
  );
}

/** Only signed-in members of a company get past this point. */
export function RequireSession() {
  const s = useSession();
  const location = useLocation();
  if (s.status === "unconfigured") return <SetupMissingPage />;
  if (s.status === "loading") return <FullPageSpinner />;
  if (s.status === "signedOut") {
    const target = `${location.pathname}${location.search}${location.hash}`;
    const next = target === "/" ? "" : `?next=${encodeURIComponent(target)}`;
    return <Navigate to={`/login${next}`} replace />;
  }
  if (s.status === "noAccess") return <NoAccessPage email={s.email} />;
  return <Outlet />;
}

export function HomeRedirect() {
  const s = useSession();
  if (s.status !== "ready") return null;
  return <Navigate to={homePath(s.current.roles)} replace />;
}

/** The desktop office app is for office roles; someone who is only a cleaner goes to the phone app. */
export function OfficeOnly({ children }: { children: ReactNode }) {
  const s = useSession();
  if (s.status !== "ready") return null;
  if (!isOfficeUser(s.current.roles)) return <Navigate to="/my" replace />;
  return <>{children}</>;
}
