import { NavLink, Outlet } from "react-router";
import { Wordmark } from "@/components/Wordmark";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/tyonjohto", label: "Työnjohto" },
  { to: "/siivooja", label: "Siivooja" },
  { to: "/esihenkilo", label: "Esihenkilö" },
];

export function AppLayout() {
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-bg focus:px-3 focus:py-2"
      >
        Siirry sisältöön
      </a>
      <header className="bg-chrome text-chrome-fg">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <NavLink to="/" className="text-white no-underline" aria-label="Vuorokone, etusivu">
            <Wordmark />
          </NavLink>
          <nav aria-label="Päävalikko">
            <ul className="m-0 flex list-none gap-1 p-0">
              {NAV.map((item) => (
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
        </div>
      </header>

      <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
        <Outlet />
      </main>

      <footer className="border-t bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-4 text-sm text-muted">
          Demo – ei Kotova Oy:n virallinen palvelu. Kaikki nimet ja tiedot ovat keksittyjä.
        </div>
      </footer>
    </div>
  );
}
