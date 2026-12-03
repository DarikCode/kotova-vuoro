import { CalendarDays, Home, UserRound } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useEffect } from "react";
import { NavLink, Outlet } from "react-router";
import type { MessageKey } from "@/i18n";
import { useI18n } from "@/i18n/useI18n";
import { cn } from "@/lib/utils";

const TABS: { to: string; icon: LucideIcon; label: MessageKey; end?: boolean }[] = [
  { to: "/my", icon: Home, label: "nav.myToday", end: true },
  { to: "/my/week", icon: CalendarDays, label: "nav.myWeek" },
  { to: "/my/profile", icon: UserRound, label: "nav.myProfile" },
];

/** Light theme colour for the browser bar while the phone app is open. */
const PHONE_THEME_COLOR = "#f3f1ec";

/**
 * Puts the light phone palette (`.theme-phone` in tokens.css) on <html>
 * while the cleaner's app is open, so sheets and toasts that render
 * outside this tree are light too.
 */
function usePhoneTheme() {
  useEffect(() => {
    const root = document.documentElement;
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    const before = meta?.content;
    root.classList.add("theme-phone");
    if (meta) meta.content = PHONE_THEME_COLOR;
    return () => {
      root.classList.remove("theme-phone");
      if (meta && before) meta.content = before;
    };
  }, []);
}

/**
 * The cleaner's phone app: warm light ground, one column, and a floating
 * black tab bar. The open tab is an orange pill with its name; the others
 * show only their icon.
 */
export function PhoneLayout() {
  const { t } = useI18n();
  usePhoneTheme();
  return (
    <div className="mx-auto min-h-dvh w-full max-w-[480px] bg-ground">
      <main id="main" className="px-4 pt-[max(env(safe-area-inset-top),1.75rem)] pb-32">
        <Outlet />
      </main>
      <nav aria-label={t("nav.app")} className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-5 pb-[max(env(safe-area-inset-bottom),1rem)]">
        <ul className="pointer-events-auto mx-auto m-0 flex max-w-[340px] list-none items-center justify-between gap-1 rounded-full bg-sidebar p-2 shadow-[0_16px_36px_-10px_rgb(20_20_20/0.45)]">
          {TABS.map(({ to, icon: Icon, label, end }) => (
            <li key={to} className="flex has-[[aria-current=page]]:grow">
              <NavLink
                to={to}
                end={end ?? false}
                className={({ isActive }) =>
                  cn(
                    "flex h-12 items-center justify-center gap-2 rounded-full text-[15px] font-semibold no-underline transition-[background-color,color,flex-grow] duration-200",
                    isActive ? "w-full bg-orange px-5 text-orange-fg" : "w-14 text-sidebar-muted hover:text-sidebar-fg",
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon className="size-[22px] shrink-0" aria-hidden="true" />
                    <span className={isActive ? undefined : "sr-only"}>{t(label)}</span>
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
