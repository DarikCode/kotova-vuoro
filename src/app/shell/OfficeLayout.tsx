import { BarChart3, Building2, CalendarDays, Clock, Inbox, Settings, Users } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { NavLink, Outlet } from "react-router";
import { switchCompany, useReadySession } from "@/app/session";
import { Wordmark } from "@/app/shell/Wordmark";
import { Avatar } from "@/components/ui/avatar";
import type { MessageKey } from "@/i18n";
import { useI18n } from "@/i18n/useI18n";
import { cn } from "@/lib/utils";

const NAV: { to: string; icon: LucideIcon; label: MessageKey }[] = [
  { to: "/today", icon: Clock, label: "nav.today" },
  { to: "/week", icon: CalendarDays, label: "nav.week" },
  { to: "/people", icon: Users, label: "nav.people" },
  { to: "/customers", icon: Building2, label: "nav.customers" },
  { to: "/reports", icon: BarChart3, label: "nav.reports" },
  { to: "/outbox", icon: Inbox, label: "nav.outbox" },
  { to: "/settings", icon: Settings, label: "nav.settings" },
];

/** Desktop office app: a Mac-style sidebar beside the content. On narrow screens the menu sits on top. */
export function OfficeLayout() {
  const { t, lang, toggleLang } = useI18n();
  const s = useReadySession();

  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-bg focus:px-3 focus:py-2">
        {t("nav.skip")}
      </a>
      <aside className="flex shrink-0 flex-col gap-4 border-line bg-sidebar px-3 py-3 md:sticky md:top-0 md:h-dvh md:w-60 md:gap-5 md:border-r md:py-5">
        <div className="flex items-center gap-3 px-2">
          <Wordmark company={s.current.company.name} />
          {s.memberships.length > 1 ? (
            <select
              aria-label={t("profile.switchCompany")}
              value={s.current.company.id}
              onChange={(e) => switchCompany(e.target.value)}
              className="ml-auto h-8 max-w-28 rounded-lg bg-fill px-2 text-xs"
            >
              {s.memberships.map((m) => (
                <option key={m.company.id} value={m.company.id}>
                  {m.company.name}
                </option>
              ))}
            </select>
          ) : null}
        </div>

        <nav aria-label={t("nav.label")} className="-mx-3 overflow-x-auto px-3 md:mx-0 md:overflow-visible md:px-0">
          <ul className="m-0 flex list-none gap-1 p-0 md:flex-col md:gap-0.5">
            {NAV.map(({ to, icon: Icon, label }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  className={({ isActive }) =>
                    cn(
                      "flex h-10 items-center gap-2.5 rounded-[10px] px-2.5 text-sm whitespace-nowrap no-underline transition-colors",
                      isActive ? "bg-accent-soft-2 font-semibold text-accent" : "text-text hover:bg-fill",
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <Icon className={cn("size-[18px]", isActive ? "text-accent" : "text-muted")} aria-hidden="true" />
                      {t(label)}
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="hidden items-center gap-2.5 rounded-xl bg-bg p-2.5 shadow-group md:mt-auto md:flex">
          <NavLink to="/profile" className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg text-text no-underline">
            <Avatar name={s.profile.displayName} size={36} />
            <span className="min-w-0 leading-tight">
              <span className="block truncate text-sm font-semibold">{s.profile.displayName}</span>
              <span className="block truncate text-xs text-muted">{t(`role.${s.current.roles[0]!}`)}</span>
            </span>
          </NavLink>
          <button
            type="button"
            onClick={toggleLang}
            aria-label={`${lang === "fi" ? "EN" : "FI"}: ${t("lang.switchLabel")}`}
            className="h-7 shrink-0 rounded-full bg-fill px-2.5 text-xs font-semibold hover:bg-fill-strong"
          >
            {lang === "fi" ? "EN" : "FI"}
          </button>
        </div>
      </aside>

      <main id="main" className="mx-auto w-full max-w-[1200px] min-w-0 flex-1 px-4 py-6 md:px-8 md:py-7">
        <Outlet />
      </main>
    </div>
  );
}
