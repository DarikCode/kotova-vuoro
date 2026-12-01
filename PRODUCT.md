# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Dispatcher (työnjohtaja, demo user Paula):** at a desktop early in the morning (about 06:30–08:00), often on the phone, re-covering a sick cleaner's visits as fast as possible.
- **Cleaners (demo users Aino, Mikko):** on their phones (installable PWA). They accept or decline offered visits, report sick, and check in and out.
- **Supervisor (esihenkilö, demo user Olli):** approves rule exceptions (overrides) and decides escalated visits.
- **Reviewers at Kotova Oy:** they judge the app as a Software Developer Trainee application demo.

## Product Purpose

Vuorokone ("shift machine") covers a cleaning company's visits when a cleaner falls ill. The goal is to go from a sick report to every visit covered, moved or escalated in a few minutes, without breaking working-time rules, while the cleaners' phones and the board stay in sync.

## Positioning

- Every suggestion is checked against real rules: 11 h rest, weekly hour limits, required skills, travel time, and no double booking (also enforced in the database).
- The app explains why each cleaner is suggested or excluded.
- Offers go to the top 3 cleaners' phones. The first to accept gets the visit, guaranteed by the database.
- The board, the supervisor's view and the cleaners' phones update live.

## Operating Context

- **Fixed demo day:** Tue 1 Dec 2026, "now" 07:00.
- **The typical session:**
  1. A cleaner reports sick, from the phone or through the dispatcher.
  2. The coverage panel walks through the uncovered visits one by one.
  3. For each visit the dispatcher assigns someone, offers it to the top 3, uses an override with a written reason, moves the time, moves the visit to another day, or escalates.
  4. The supervisor reviews overrides and escalations.
- **Messages:** text messages are drafts in an outbox; nothing is sent.

## Capabilities and Constraints

- **Stack:** React 19, Vite, TypeScript, Tailwind 4, shadcn + Animate UI, Motion, Supabase (Postgres RLS, RPCs, Realtime). Package versions are pinned.
- **Language:** Finnish UI by default, with an FI/EN toggle.
- **Data:** fictional only. No Kotova data, no Kotova systems, no real people.
- **Tests:** accessible names are relied on by the Playwright end-to-end tests.

## Brand Commitments

- **Kotova look:** colours and fonts only. Navy #000C54, green #61CE70, Nunito Sans + Roboto.
- **Not allowed:** the Kotova logo, photographs or Kotova text.
- **Footer:** "Demo – ei Kotova Oy:n virallinen palvelu" stays.
- **Quality bar:** the user set 7shifts and Homebase, polished shift-scheduling products, as the craft bar. The tone the user chose is a calm, precise work tool.

## Evidence on Hand

- **Data:** the fictional seed data in `src/lib/seed.ts` (cleaners, customers, districts, travel times, visits).
- **What does not exist:** real customers, testimonials or figures. None may be invented.

## Product Principles

1. The broken day must be visible at a glance, and the next action must be obvious.
2. Explain every recommendation with the real rule or fact behind it.
3. Never hide the schedule while deciding about it.
4. A phone is a first-class surface for cleaners.
5. Honest demo: fictional data, nothing sent, clearly labelled.

## Accessibility & Inclusion

- Touch targets of at least 44 px.
- Keyboard and screen-reader support.
- Respect reduced motion.
- Lighthouse accessibility score of at least 95.
