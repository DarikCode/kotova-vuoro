# Vuorokone

Scheduling and sick-day cover for Kotova Oy's cleaning teams: plan recurring visits, cover a sick cleaner's visits in minutes with rule-checked replacements, and keep cleaners' phones and the office in sync. Free to use and free to run.

- Product plan: see the "Vuorokone for Kotova Oy — Product Plan" document
- UI design: see the "Vuorokone UI Design" canvas; the rules are in [DESIGN.md](DESIGN.md)
- Grew out of the demo at DarikCode/kotova-vuorodemo (that repo stays as it is)

**Status:** Phase 2 in progress. Phases 0–1 are built (foundation; setup data, recurring visits, week board and publishing). Phase 2 adds the database rule gate, sick reports, the Today coverage panel, the cleaner's week view, offers (first to accept gets the visit) and check-in/out.

The plan, phase by phase, with what is built and what is left: [PLAN.md](PLAN.md).

## What works now

- **Sign in with an email link.** No passwords. Only invited addresses can create an account (enforced by an auth hook in the database).
- **People.** Owners and admins invite people with roles (owner, admin, dispatcher, supervisor, cleaner), change roles and remove members. A company always keeps at least one owner; only owners can make owners.
- **Company settings.** Name, time zone and default language, areas, skills, the travel-time grid between areas, and a log of recent changes.
- **Cleaner details.** Home area, skills, weekly and daily hour limits, preferred hours, employment dates.
- **Customers and sites.** Search, archive and restore; each site has its area, usual duration, start window, required skills, preferred and blocked cleaners, and door codes visible to planners only.
- **Two apps in one.** Office staff get the desktop app; someone who is only a cleaner lands in the phone app.
- **Finnish and English**, accessible (WCAG 2.1 AA, checked automatically), real dates in the company's time zone, safe across daylight-saving changes.

## Run it locally

Needs Node.js 22.12+ and Docker.

```bash
npm install
npm run db:start      # local Supabase on ports 55321–55324 (separate from the demo's)
cp .env.example .env.development.local   # then paste the publishable key `db:start` printed
npm run dev           # http://localhost:5174
```

Sign in with one of the seeded test addresses (`supabase/seed.sql`):

| Address | Roles |
| --- | --- |
| owner@vuorokone.example | owner, admin, dispatcher |
| supervisor@vuorokone.example | supervisor |
| aino@vuorokone.example | cleaner |

Nothing is really emailed locally: the sign-in link lands in the test inbox at http://127.0.0.1:55324, or print it with `npm run dev:link -- owner@vuorokone.example`. Open the link in the same browser that asked for it.

## Tests

```bash
npm run typecheck
npm run test:coverage   # unit tests (rules engine, dates, roles, texts, colour contrast); 90 % coverage floor
npm run test:db         # database security tests (pgTAP): company isolation, roles, invitations
npm run test:e2e        # real browsers: sign-in links, inviting, joining, permissions, accessibility
```

CI runs all of them on every push and pull request.

## How it is built

React 19 · Vite · TypeScript · Tailwind CSS 4 · TanStack Query · Supabase (Postgres with row-level security, auth, later realtime) · Playwright · Vitest · pgTAP.

- `supabase/migrations/` – the database. Every table has row-level security; every change goes through a function that checks the caller's role and writes the activity log.
- `src/app/` – screens, layouts, session and data hooks.
- `src/lib/` – small tested helpers (roles, dates in time zones, errors).
- `src/engine/` – the demo's rules engine (rest times, weekly limits, skills, travel, ranking, offers), kept with its tests and adapted to real dates in Phase 2.

## Free to run

Everything runs on free tiers with no card on file: Supabase Free for the database and sign-in, static hosting for the app. Before going live, the hosted project needs the same `before_user_created` hook as `supabase/config.jsonc`, and a free transactional email service as custom SMTP (Supabase's built-in email sending is only meant for testing).

## License

MIT
