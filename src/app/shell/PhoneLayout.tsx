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

/** The cleaner's phone app: one column, large titles and a frosted tab bar at the bottom. */
export function PhoneLayout() {
  const { t } = useI18n();
  return (
    <div className="mx-auto min-h-dvh w-full max-w-[480px] bg-ground">
      <main id="main" className="px-4 pt-[max(env(safe-area-inset-top),2.5rem)] pb-28">
        <Outlet />
      </main>
      <nav
        aria-label={t("nav.app")}
        className="fixed inset-x-0 bottom-0 z-40 border-t-[0.5px] border-[rgb(11_16_51/0.16)] bg-[rgb(249_249_251/0.88)] pb-[max(env(safe-area-inset-bottom),0.75rem)] backdrop-blur-xl backdrop-saturate-[1.8]"
      >
        <ul className="mx-auto m-0 grid max-w-[480px] list-none grid-cols-3 p-0 pt-1.5">
          {TABS.map(({ to, icon: Icon, label, end }) => (
            <li key={to}>
              <NavLink
                to={to}
                end={end ?? false}
                className={({ isActive }) =>
                  cn(
                    "flex min-h-12 flex-col items-center justify-center gap-0.5 text-[11px] no-underline",
                    isActive ? "font-semibold text-accent" : "font-medium text-muted",
                  )
                }
              >
                <Icon className="size-6" aria-hidden="true" />
                {t(label)}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
