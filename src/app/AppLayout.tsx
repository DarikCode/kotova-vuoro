import { Languages, LogOut, RotateCcw } from "lucide-react";
import { NavLink, Outlet } from "react-router";
import { appStore, useAppState } from "@/app/appStore";
import { SessionGate } from "@/app/Gate";
import { isStaff, signOut, useSession } from "@/app/session";
import { useOfferExpiry } from "@/app/useOffers";
import { showToast, ToastHost } from "@/components/Toast";
import { Wordmark } from "@/components/Wordmark";
import { useI18n } from "@/i18n/useI18n";
import { cn } from "@/lib/utils";

export function AppLayout() {
  const { t, lang, toggleLang } = useI18n();
  const { persisted, data, status } = useAppState();
  // Offers expire on whichever screen is open (and on the server every minute).
  useOfferExpiry(data, status === "ready");
  const session = useSession();
  const staff = isStaff(session);
  const signedIn = session.status === "signedIn" ? session.profile : null;

  // Local mode shows every view; signed in, each role sees only its own.
  const nav = [
    ...(staff ? [{ to: "/tyonjohto", label: t("nav.dispatcher") }] : []),
    ...(session.status === "local" || signedIn?.role === "cleaner" ? [{ to: "/siivooja", label: t("nav.cleaner") }] : []),
    ...(session.status === "local" || signedIn?.role === "supervisor" ? [{ to: "/esihenkilo", label: t("nav.supervisor") }] : []),
  ].filter(() => session.status === "local" || signedIn !== null);

  const reset = () => {
    if (window.confirm(t("action.resetConfirm"))) void appStore.reset().then(() => showToast(t("action.resetDone")));
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-bg focus:px-3 focus:py-2"
      >
        {t("nav.skip")}
      </a>
      <header className="bg-chrome text-chrome-fg">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-2">
          <NavLink to="/" className="py-1 text-white no-underline" aria-label={t("nav.home")}>
            <Wordmark />
          </NavLink>
          <div className="flex flex-wrap items-center gap-1">
            <nav aria-label={t("nav.label")}>
              <ul className="m-0 flex list-none gap-1 p-0">
                {nav.map((item) => (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      className={({ isActive }) =>
                        cn(
                          "inline-flex min-h-11 items-center rounded-md px-3 text-sm font-medium text-white/80 no-underline hover:bg-white/10 hover:text-white",
                          isActive && "bg-white/15 text-white",
                        )
                      }
                    >
                      {item.label}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </nav>
            <button
              type="button"
              onClick={toggleLang}
              title={t("lang.switchLabel")}
              className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md border border-white/25 bg-transparent px-3 text-sm font-medium text-white hover:bg-white/10"
            >
              <Languages aria-hidden="true" className="size-4" />
              {/* Visible text is the accessible name; it is in the other language. */}
              <span lang={lang === "fi" ? "en" : "fi"}>{t("lang.switch")}</span>
            </button>
            {signedIn && (
              <button
                type="button"
                onClick={() => void signOut()}
                className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md border border-white/25 bg-transparent px-3 text-sm font-medium text-white hover:bg-white/10"
              >
                <LogOut aria-hidden="true" className="size-4" />
                {t("auth.signOut")}
              </button>
            )}
          </div>
        </div>
      </header>

      {!persisted && (
        <div role="status" className="bg-warning-soft px-4 py-2 text-center text-sm text-warning">
          {t("error.storage")}
        </div>
      )}

      <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
        {signedIn && (
          <p className="m-0 mb-4 text-sm text-muted">
            {t("auth.signedInAs", { name: signedIn.displayName, role: t(`role.${signedIn.role}`) })}
          </p>
        )}
        <SessionGate>
          <Outlet />
        </SessionGate>
      </main>

      <footer className="border-t bg-surface">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm text-muted">
          <span>{t("footer.disclaimer")}</span>
          {staff && (session.status === "local" || signedIn) && (
          <button
            type="button"
            onClick={reset}
            className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md border bg-bg px-3 font-medium text-text hover:bg-surface-2"
          >
            <RotateCcw aria-hidden="true" className="size-4" />
            {t("action.reset")}
          </button>
          )}
        </div>
      </footer>
      <ToastHost />
    </div>
  );
}
