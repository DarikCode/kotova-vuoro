import { PersonAvatar } from "@/app/PersonAvatar";
import { BarChart3, Building2, CalendarDays, Check, ChevronDown, Clock, Inbox, Settings, Users } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { NavLink, Outlet } from "react-router";
import { switchCompany, useReadySession } from "@/app/session";
import type { MessageKey } from "@/i18n";
import { useI18n } from "@/i18n/useI18n";
import { initials } from "@/lib/people";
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

const pill = "inline-flex h-9 items-center gap-2 rounded-full bg-fill px-3 text-[13px] font-medium text-text transition-colors hover:bg-fill-strong";

/**
 * Desktop office app: a dark icon rail with small labels under the icons,
 * and a slim top bar with the company, language and profile. On narrow
 * screens the rail turns into a scrolling row on top.
 */
export function OfficeLayout() {
  const { t, lang, toggleLang } = useI18n();
  const s = useReadySession();
  const company = s.current.company;

  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-bg focus:px-3 focus:py-2">
        {t("nav.skip")}
      </a>

      <aside className="flex shrink-0 items-center gap-3 border-line bg-sidebar px-3 py-2 md:sticky md:top-0 md:h-dvh md:w-[100px] md:flex-col md:gap-6 md:border-r md:px-2 md:py-5">
        <span
          title="Vuorokone"
          className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-navy shadow-[inset_0_1px_0_rgb(255_255_255/0.15),0_0_0_1px_rgb(255_255_255/0.12)]"
        >
          <Check className="size-5 text-white" strokeWidth={2.6} aria-hidden="true" />
        </span>

        <nav aria-label={t("nav.label")} className="min-w-0 overflow-x-auto md:w-full md:overflow-visible">
          <ul className="m-0 flex list-none gap-1 p-0 md:flex-col md:gap-2">
            {NAV.map(({ to, icon: Icon, label }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  className="group flex w-[76px] flex-col items-center gap-1 rounded-xl px-1 py-1 text-center no-underline md:w-full"
                >
                  {({ isActive }) => (
                    <>
                      <span
                        className={cn(
                          "grid size-9 place-items-center rounded-full transition-colors",
                          isActive ? "bg-fill-strong text-text" : "text-muted group-hover:bg-fill group-hover:text-text",
                        )}
                      >
                        <Icon className="size-[18px]" aria-hidden="true" />
                      </span>
                      <span
                        className={cn(
                          "text-[11px] leading-[1.2] [overflow-wrap:anywhere] hyphens-auto",
                          isActive ? "font-semibold text-text" : "font-medium text-muted group-hover:text-text",
                        )}
                      >
                        {t(label)}
                      </span>
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 bg-ground/85 px-4 backdrop-blur-xl md:px-8">
          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={toggleLang}
              aria-label={`${lang === "fi" ? "EN" : "FI"}: ${t("lang.switchLabel")}`}
              className={cn(pill, "font-semibold")}
            >
              {lang === "fi" ? "EN" : "FI"}
            </button>

            <label className={cn(pill, "relative pr-2.5")}>
              <span aria-hidden="true" className="grid size-6 place-items-center rounded-full bg-accent-soft text-[10px] font-semibold text-accent">
                {initials(company.name)}
              </span>
              {s.memberships.length > 1 ? (
                <>
                  <span className="sr-only">{t("profile.switchCompany")}</span>
                  <span aria-hidden="true" className="max-w-40 truncate">
                    {company.name}
                  </span>
                  <ChevronDown className="size-4 text-muted" aria-hidden="true" />
                  <select
                    value={company.id}
                    onChange={(e) => switchCompany(e.target.value)}
                    className="absolute inset-0 cursor-pointer opacity-0"
                  >
                    {s.memberships.map((m) => (
                      <option key={m.company.id} value={m.company.id}>
                        {m.company.name}
                      </option>
                    ))}
                  </select>
                </>
              ) : (
                <span className="max-w-40 truncate">{company.name}</span>
              )}
            </label>

            <NavLink
              to="/profile"
              className={({ isActive }) => cn("rounded-full", isActive && "ring-2 ring-accent ring-offset-2 ring-offset-ground")}
            >
              <span className="sr-only">{`${t("profile.title")}: ${s.profile.displayName}`}</span>
              <PersonAvatar userId={s.profile.id} name={s.profile.displayName} size={34} />
            </NavLink>
          </div>
        </header>

        <main id="main" className="mx-auto w-full max-w-[1280px] min-w-0 flex-1 px-4 pt-2 pb-10 md:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
