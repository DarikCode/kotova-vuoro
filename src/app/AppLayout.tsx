import { Suspense } from "react";
import { Languages, LogOut, RotateCcw } from "lucide-react";
import { NavLink, Outlet } from "react-router";
import { appStore, useAppState } from "@/app/appStore";
import { SessionGate } from "@/app/Gate";
import { isStaff, signOut, useSession } from "@/app/session";
import { useOfferExpiry } from "@/app/useOffers";
import { showToast, ToastHost } from "@/components/Toast";
import { initials } from "@/components/Avatar";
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
      <header className="sticky top-0 z-40 bg-chrome text-chrome-fg">
        <div className="mx-auto flex h-14 max-w-[100rem] items-center gap-2 px-3 sm:gap-6 sm:px-6">
          <NavLink to="/" className="shrink-0 py-1 text-white no-underline">
            <Wordmark />
            <span className="sr-only">, {t("nav.home")}</span>
          </NavLink>
          <nav aria-label={t("nav.label")} className="hidden self-stretch sm:flex">
            <ul className="m-0 flex list-none gap-1 p-0">
              {nav.map((item) => (
                <li key={item.to} className="flex">
                  <NavLink
                    to={item.to}
                    className={({ isActive }) =>
                      cn(
                        "relative inline-flex items-center px-3 text-sm font-medium text-white/70 no-underline transition-colors hover:text-white",
                        "after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full after:bg-transparent",
                        isActive && "text-white after:bg-white",
                      )
                    }
                  >
                    {item.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
          <div className="ml-auto flex items-center gap-1">
            <button
              type="button"
              onClick={toggleLang}
              title={t("lang.switchLabel")}
              className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md border-0 bg-transparent px-2.5 text-sm font-medium text-white/80 transition-colors hover:bg-white/10 hover:text-white"
            >
              <Languages aria-hidden="true" className="size-4" />
              {/* Visible text is the accessible name; it is in the other language. */}
              <span lang={lang === "fi" ? "en" : "fi"}>{t("lang.switch")}</span>
            </button>
            {signedIn && (
              <>
                <span aria-hidden="true" className="mx-1 hidden h-6 w-px bg-white/15 md:block" />
                <span className="hidden items-center gap-2 pr-1 md:flex">
                  <span className="grid size-8 place-items-center rounded-full bg-white/12 font-display text-xs font-bold text-white">
                    {initials(signedIn.displayName)}
                  </span>
                  <span className="leading-tight">
                    <span className="block text-sm font-semibold text-white">{signedIn.displayName}</span>
                    <span className="block text-xs text-white/60">{t(`role.${signedIn.role}`)}</span>
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => void signOut()}
                  title={t("auth.signOut")}
                  className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md border-0 bg-transparent px-2.5 text-sm font-medium text-white/80 transition-colors hover:bg-white/10 hover:text-white"
                >
                  <LogOut aria-hidden="true" className="size-4" />
                  <span className="sr-only sm:not-sr-only">{t("auth.signOut")}</span>
                </button>
              </>
            )}
          </div>
        </div>
        {/* Phones: the views as a second row of tabs. */}
        {nav.length > 1 && (
          <nav aria-label={t("nav.label")} className="border-t border-white/10 sm:hidden">
            <ul className="m-0 flex list-none p-0">
              {nav.map((item) => (
                <li key={item.to} className="flex-1">
                  <NavLink
                    to={item.to}
                    className={({ isActive }) =>
                      cn(
                        "flex min-h-11 items-center justify-center text-sm font-medium text-white/70 no-underline",
                        isActive && "text-white shadow-[inset_0_-2px_0_#ffffff]",
                      )
                    }
                  >
                    {item.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </header>

      {!persisted && (
        <div role="status" className="bg-warning-soft px-4 py-2 text-center text-sm text-warning">
          {t("error.storage")}
        </div>
      )}

      {/* At least one screen tall, so the footer never sits on screen while a page loads (no layout shift). */}
      <main id="main" className="mx-auto min-h-[calc(100dvh-3.5rem)] w-full max-w-[100rem] flex-1 px-3 py-5 sm:px-6 sm:py-6">
        {signedIn && (
          <p className="sr-only">{t("auth.signedInAs", { name: signedIn.displayName, role: t(`role.${signedIn.role}`) })}</p>
        )}
        <SessionGate>
          <Suspense fallback={<p role="status" className="m-0 text-sm text-muted">{t("common.loading")}</p>}>
            <Outlet />
          </Suspense>
        </SessionGate>
      </main>

      <footer className="border-t bg-bg">
        <div className="mx-auto flex max-w-[100rem] flex-wrap items-center justify-between gap-3 px-3 py-3 text-sm text-muted sm:px-6">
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
