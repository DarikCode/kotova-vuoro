import { CalendarDays, Clock, UserRound } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { NavLink, Outlet } from "react-router";
import type { MessageKey } from "@/i18n";
import { useI18n } from "@/i18n/useI18n";
import { cn } from "@/lib/utils";

const TABS: { to: string; icon: LucideIcon; label: MessageKey; end?: boolean }[] = [
  { to: "/my", icon: Clock, label: "nav.myToday", end: true },
  { to: "/my/week", icon: CalendarDays, label: "nav.myWeek" },
  { to: "/my/profile", icon: UserRound, label: "nav.myProfile" },
];

/**
 * The cleaner's phone app, in the office app's dark palette: one column and
 * a standard tab bar at the bottom. The open tab takes the accent, the way
 * a native tab bar does.
 */
export function PhoneLayout() {
  const { t } = useI18n();
  return (
    <div className="mx-auto min-h-dvh w-full max-w-[480px] bg-ground">
      <main id="main" className="px-4 pt-[max(env(safe-area-inset-top),1.5rem)] pb-28">
        <Outlet />
      </main>
      <nav
        aria-label={t("nav.app")}
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-sidebar/80 pb-[max(env(safe-area-inset-bottom),0.5rem)] backdrop-blur-xl backdrop-saturate-150"
      >
        <ul className="mx-auto m-0 grid max-w-[480px] list-none grid-cols-3 p-0">
          {TABS.map(({ to, icon: Icon, label, end }) => (
            <li key={to}>
              <NavLink
                to={to}
                end={end ?? false}
                className={({ isActive }) =>
                  cn(
                    "flex h-[52px] flex-col items-center justify-center gap-[3px] text-[10.5px] font-medium tracking-[0.01em] no-underline transition-colors duration-150",
                    isActive ? "text-accent" : "text-muted active:text-text",
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon className="size-[23px]" strokeWidth={isActive ? 2.25 : 1.75} aria-hidden="true" />
                    {t(label)}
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
