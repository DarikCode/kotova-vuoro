import { Loader2 } from "lucide-react";
import type { ReactNode } from "react";
import { Navigate } from "react-router";
import { appStore, useAppState } from "@/app/appStore";
import { LoginPage } from "@/app/LoginPage";
import { isStaff, useSession } from "@/app/session";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/useI18n";
import { HOME_BY_ROLE } from "@/lib/demoAccounts";
import type { RemoteStore } from "@/lib/remote/remoteStore";

export function Loading() {
  const { t } = useI18n();
  return (
    <div role="status" className="flex items-center gap-2 py-16 text-muted">
      <Loader2 aria-hidden="true" className="size-5 animate-spin" />
      {t("app.loading")}
    </div>
  );
}

/** Login screen, loading and error states in Supabase mode; passes through in local mode. */
export function SessionGate({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const session = useSession();
  const { status } = useAppState();

  if (session.status === "local") return <>{children}</>;
  if (session.status === "loading") return <Loading />;
  if (session.status === "signedOut") return <LoginPage />;
  if (status === "loading") return <Loading />;
  if (status === "error") {
    return (
      <div role="alert" className="space-y-3 py-10">
        <p className="m-0 font-semibold text-danger">{t("app.loadError")}</p>
        <Button onClick={() => void (appStore as RemoteStore).load()} className="min-h-11">
          {t("app.retry")}
        </Button>
      </div>
    );
  }
  return <>{children}</>;
}

/** Dispatcher and supervisor pages: a cleaner is sent to their own app. */
export function StaffOnly({ children }: { children: ReactNode }) {
  const session = useSession();
  if (isStaff(session)) return <>{children}</>;
  return <Navigate to="/siivooja" replace />;
}

/** The cleaner app: cleaners, or anyone in local mode (with a picker). Staff go to their own start page. */
export function CleanerOnly({ children }: { children: ReactNode }) {
  const session = useSession();
  if (session.status === "signedIn" && session.profile.role !== "cleaner") {
    return <Navigate to={HOME_BY_ROLE[session.profile.role]} replace />;
  }
  return <>{children}</>;
}

/** Supervisor decisions: the supervisor (or anyone in local mode). Others go to their own start page. */
export function SupervisorOnly({ children }: { children: ReactNode }) {
  const session = useSession();
  if (session.status === "signedIn" && session.profile.role !== "supervisor") {
    return <Navigate to={HOME_BY_ROLE[session.profile.role]} replace />;
  }
  return <>{children}</>;
}

/** Signed-in users land on their role's start page instead of the intro page. */
export function RoleHome({ children }: { children: ReactNode }) {
  const session = useSession();
  if (session.status === "signedIn") return <Navigate to={HOME_BY_ROLE[session.profile.role]} replace />;
  return <>{children}</>;
}
