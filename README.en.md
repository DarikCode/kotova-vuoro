<div align="center">

# Vuorokone

**Plans cleaning visits and covers sick days, with every work-time rule checked in the database.**

Built for Kotova Oy's cleaning teams · Working demo, December 2026

**[Open the live app](https://vuorokone-app.pages.dev)** · [Suomeksi](README.md) · [Project site](https://vuorokone.pages.dev/) · [Presentation (Finnish)](https://vuorokone.pages.dev/presentation/) · [System design](https://vuorokone.pages.dev/system-design/) · [PDF](https://vuorokone.pages.dev/presentation/vuorokone-esittely.pdf)

<br>

<img src="docs/demo/sick-day.gif" alt="A sick day from start to finish: Aino reports sick on her phone, the office sees the visit without a cleaner, picks Leena by fit score, and the visit is on Leena's phone at once" width="100%">

<sub>A sick day from start to finish in the real app: phone → office → the replacement's phone.</sub>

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

## Try the live app

**https://vuorokone-app.pages.dev** works on a phone and on a computer. It runs on fictional sample data: a made-up company with 20 cleaners, 16 customers and a planned week.

### Log in

The login page opens in Finnish; **In English** in the top right switches the language. Choose **Email** (Sähköposti), type the address and the password, and press **Sign in** (Kirjaudu sisään).

Every demo account uses the same password: **`vuoro-demo-2026`**

| Account | Who | Role | Opens |
| --- | --- | --- | --- |
| `owner@vuorokone.example` | Paula Paavola | owner, admin, dispatcher | the office app: everything |
| `supervisor@vuorokone.example` | Olli Ojala | supervisor | the office app |
| `aino@vuorokone.example` | Aino Lehtinen | cleaner, works Mon–Fri | the phone app |
| `leena@vuorokone.example` | Leena Mäkinen | cleaner | the phone app |
| `mirja@`, `jussi@`, `sanna@`, `timo@`, `hanna@`, `emilia@`, `grace@`, `johanna@`, `fatima@`, `riikka@`, `amara@`, `joy@`, `noora@`, `linh@`, `daniel@`, `mikko@`, `minh@`, `marco@` + `vuorokone.example` | the rest of the team | cleaner | the phone app |

Email links ("Sign in with an email link") don't work on the live demo: the addresses are made up and nothing is emailed. Use the password.

> The password is public to anyone who can read this repository. Keep the repository private, and change the password (see [HOSTING.md](HOSTING.md)) before the demo holds anything real.

### A five-minute tour: a sick day from start to finish

Use two windows, for example a phone and a computer, or a normal and a private browser window. Do it on a weekday, when Aino has visits.

1. **Phone, as Aino** (`aino@vuorokone.example`). **Today** shows her visits on a timeline. Tap **Report sick**, choose **Today** and tap **Report**. No reason is asked.
2. **Computer, as the owner** (`owner@vuorokone.example`). **Today** now shows Aino as away and her visit without a cleaner. Press **Find cleaner**: colleagues are ranked by fit score (travel, familiarity, balance), and each shows the rules they pass or break.
3. Pick the best fit (in the sample data usually Leena Mäkinen), or press **Offer** to send the visit to up to three people; the first to accept gets it. A choice made from **Today** reaches the phone at once; changes made on the **Week plan** go out only when you press **Publish**.
4. **Phone, as Leena** (`leena@vuorokone.example`). The visit is on her **Today**. **Start visit** checks her in, **Mark as done** checks her out, and the hours show up in the office's **Hours and reports**.

More to try as the owner: **Customers** (sites, door codes, recurring visits), **People** (roles, invitations, photos), **Outbox** (customer notices in the customer's language), **Settings** (areas, skills, travel times, the activity log). As a cleaner: **Week** and **Me** (photo, language, password).

Changes stay until the demo data is reset; [HOSTING.md](HOSTING.md) says how.

## Status

| | |
| --- | --- |
| **Works in the demo** | Company, roles, invitations and sign-in · customers, sites and recurring visits · week board, rules, fit score and publishing · sick reports, offers and check-in/out · hours, CSV reports and the customer outbox · profile photos |
| **Next** | Push notifications with email fallback · supervisor approval inbox · the day view offline · privacy tools (record, export, erase) · Swedish and customer import · going online and staff training |

The plan, phase by phase: [PLAN.md](PLAN.md). The demo runs on fictional sample data only.

## Architecture

<img src="docs/presentation/img/arch-demo.png" alt="Demo architecture: the browser loads the app from Vite and calls a local Supabase stack in Docker, all backed by one PostgreSQL database">

The browser loads a React app and talks to Supabase through one gateway. Every rule lives in PostgreSQL: row-level security on every table, and every change goes through a security-definer function that checks the caller's role and writes the activity log. pg_cron makes the next weeks' visits at 01:15 UTC every night. Locally, Mailpit catches every email.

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

## Run it locally

Needs [Node.js](https://nodejs.org) 22.12 or newer and [Docker Desktop](https://www.docker.com/products/docker-desktop/), running.

```bash
git clone https://github.com/DarikCode/kotova-vuoro.git
cd kotova-vuoro
npm install
npm run db:start      # local Supabase in Docker on ports 55321–55324; the first start downloads images
cp .env.example .env.development.local
```

Open `.env.development.local` and paste the publishable key that `db:start` printed (`npx supabase@3.4.0 status` prints it again). Then:

```bash
npm run dev           # http://localhost:5174
```

`npm run db:stop` stops the database; `npm run db:reset` puts the sample data back as it was.

Sign in with the same accounts and password as the live demo (above). Locally, email links work too: they never leave your computer: they land in the test inbox at http://127.0.0.1:55324, or print one with `npm run dev:link -- owner@vuorokone.example`.

## Tests

```bash
npm run typecheck
npm run test:coverage   # 1,024 unit tests: rules engine, fit score, dates, roles, texts, colour contrast
npm run test:db         # 256 database tests (pgTAP): company isolation, roles, rule gate, photos
npm run test:e2e        # 23 browser flows in Chromium and Firefox, with accessibility checks
```

CI runs all of them on every push and pull request.

## Hosting

| What | Where | Publish a new version |
| --- | --- | --- |
| The app | Cloudflare Pages, project `vuorokone-app` → https://vuorokone-app.pages.dev | `npm run build && npx wrangler pages deploy dist --project-name vuorokone-app --branch main` |
| Database, sign-in, photos | Supabase, project `Kotova_vuoro` (EU) | `npx supabase@3.4.0 db push --remote` |
| Project site (`docs/`) | Cloudflare Pages, project `vuorokone` → https://vuorokone.pages.dev | `npx wrangler pages deploy docs --project-name vuorokone --branch main` |

Step by step, with first-time setup, resetting the demo data, changing the password and fixing common problems: **[HOSTING.md](HOSTING.md)**.

## Free to run

Everything runs on free tiers with no card on file: Supabase Free for the database, sign-in and storage, and static hosting for the app. Before going live, the hosted project needs the same `before_user_created` hook as `supabase/config.jsonc` and a free transactional email service as custom SMTP.

## License

[MIT](LICENSE). Demo photos are from Unsplash; see [supabase/seed-avatars.CREDITS.md](supabase/seed-avatars.CREDITS.md).
