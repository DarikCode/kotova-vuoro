<div align="center">

# Vuorokone

**Plans cleaning visits and covers sick days, with every work-time rule checked in the database.**

Built for Kotova Oy's cleaning teams · Working demo, December 2026

**[Open the live app](https://vuorokone-app.pages.dev)** · [Project site](https://vuorokone.pages.dev/) · [Presentation (Finnish)](https://vuorokone.pages.dev/presentation/) · [System design](https://vuorokone.pages.dev/system-design/) · [PDF](https://vuorokone.pages.dev/presentation/vuorokone-esittely.pdf)

<br>

<img src="docs/presentation/img/office-week.jpg" alt="The office's week board: cleaners as rows, days as columns, hours against each cleaner's weekly limit" width="72%">&nbsp;&nbsp;<img src="docs/presentation/img/phone-today.jpg" alt="The cleaner's phone app: today's visits on a timeline with a Start visit button" width="22%">

</div>

## What it does

A cleaning company plans hundreds of recurring visits a week, and every morning someone calls in sick. Vuorokone handles both ends:

- **The office plans the week.** Recurring visits are made from customer agreements every night, four weeks ahead. Cleaners are rows on one board, each with their hours against their weekly limit. Nothing reaches a phone until the week is published.
- **The database checks the rules.** Skills, blocked cleaners, employment dates, absences, overlaps, 11 hours of daily rest and daily and weekly limits are enforced in PostgreSQL, so no screen or API call can get around them.
- **A sick day is covered in minutes.** A cleaner reports sick on the phone (dates only, never why). The office's Today view shows the open visits at once, with colleagues ranked by a fit score (travel 50, familiarity 25, balance 25). The replacement sees the visit as soon as it is published, or the visit is offered to up to three people and the first to accept gets it.
- **The cleaner gets a phone app made for one hand.** Today on a timeline, the week ahead, check-in and check-out, and their own profile photo.
- **The loop closes.** Hours from check-ins, corrections with a reason, CSV files for payroll, and customer notices drafted in the customer's language.

Finnish and English throughout, WCAG 2.1 AA (checked automatically), and real dates in the company's time zone, safe across daylight-saving changes.

<table>
<tr>
<td width="50%"><img src="docs/presentation/img/office-assign.jpg" alt="Assigning a visit: colleagues ranked by fit score with the rules each one passes"></td>
<td width="50%"><img src="docs/presentation/img/flow2-office-today.jpg" alt="The office's Today view: a visit without a cleaner after a sick report"></td>
</tr>
<tr>
<td><sub><b>Assigning a visit.</b> Colleagues ranked by fit score, with the rules each one passes or breaks.</sub></td>
<td><sub><b>Today.</b> A sick report shows up at once as a visit without a cleaner.</sub></td>
</tr>
</table>

## Status

| | |
| --- | --- |
| **Works in the demo** | Company, roles, invitations and sign-in · customers, sites and recurring visits · week board, rules, fit score and publishing · sick reports, offers and check-in/out · hours, CSV reports and the customer outbox · profile photos |
| **Next** | Push notifications with email fallback · supervisor approval inbox · the day view offline · privacy tools (record, export, erase) · Swedish and customer import · going online and staff training |

The plan, phase by phase: [PLAN.md](PLAN.md). The demo runs on fictional sample data only.

## Architecture

<img src="docs/presentation/img/arch-demo.png" alt="Demo architecture: the browser loads the app from Vite and calls a local Supabase stack in Docker, all backed by one PostgreSQL database">

The browser loads a React app and talks to Supabase through one gateway. Every rule lives in PostgreSQL: row-level security on every table, and every change goes through a security-definer function that checks the caller's role and writes the activity log. pg_cron makes the next weeks' visits at 01:15 every night. Locally, Mailpit catches every email.

The [system design page](https://vuorokone.pages.dev/system-design/) has both architectures (the demo today and the real app online), what changes between them, and the key flows.

**Stack:** React 19 · TypeScript · Vite · Tailwind CSS 4 · TanStack Query · Supabase (PostgreSQL, Auth, Storage, Edge Functions, pg_cron) · Vitest · pgTAP · Playwright.

```
supabase/migrations/   the database: tables, row-level security, rule gate, nightly jobs
supabase/functions/    the sign-in edge function
supabase/seed.sql      the 20-person demo team, customers and a planned week
src/app/               screens, the office and phone layouts, session and data hooks
src/lib/               small tested helpers: fit score, roles, dates in time zones
src/engine/            the rules engine: rest times, limits, skills, travel, ranking
docs/                  the project site: presentation and system design
```

## Live demo

The app runs at **https://vuorokone-app.pages.dev** on fictional sample data: the front end on Cloudflare Pages, the database, sign-in, photos and the sign-in function on the hosted Supabase project. Sign in with one of the test accounts below and the shared password from `supabase/seed.sql`.

To publish a new version of the app, and to move new migrations to the hosted database:

```bash
npm run build && npx wrangler pages deploy dist --project-name vuorokone-app --branch main
npx supabase@3.4.0 db push --remote
```

`.env.production` holds the hosted project's address and publishable key, both public by design.

## Run it locally

Needs Node.js 22.12+ and Docker.

```bash
npm install
npm run db:start      # local Supabase on ports 55321–55324
cp .env.example .env.development.local   # then paste the publishable key db:start printed
npm run dev           # http://localhost:5174
```

Sign in with a seeded test account (see `supabase/seed.sql` for the shared local password):

| Address | Roles | Lands in |
| --- | --- | --- |
| owner@vuorokone.example | owner, admin, dispatcher | office app |
| supervisor@vuorokone.example | supervisor | office app |
| aino@vuorokone.example | cleaner | phone app |

Sign-in links never leave your computer: they land in the test inbox at http://127.0.0.1:55324, or print one with `npm run dev:link -- owner@vuorokone.example`. `npm run db:reset` puts the sample data back as it was.

## Tests

```bash
npm run typecheck
npm run test:coverage   # 1,024 unit tests: rules engine, fit score, dates, roles, texts, colour contrast
npm run test:db         # 256 database tests (pgTAP): company isolation, roles, rule gate, photos
npm run test:e2e        # 23 browser flows in Chromium and Firefox, with accessibility checks
```

CI runs all of them on every push and pull request.

## Project site

The site in `docs/` is hosted on Cloudflare Pages at https://vuorokone.pages.dev. To publish a new version:

```bash
npx wrangler pages deploy docs --project-name vuorokone --branch main
```

## Free to run

Everything runs on free tiers with no card on file: Supabase Free for the database, sign-in and storage, and static hosting for the app. Before going live, the hosted project needs the same `before_user_created` hook as `supabase/config.jsonc` and a free transactional email service as custom SMTP.

## License

[MIT](LICENSE). Demo photos are from Unsplash; see [supabase/seed-avatars.CREDITS.md](supabase/seed-avatars.CREDITS.md).
