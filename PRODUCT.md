# Product

## Platform

web (office app on desktop, installable phone app for cleaners)

## Users

- **Owner / admin (Kotova's office):** set up the company, invite people, manage roles and settings.
- **Dispatcher (työnjohtaja):** at a desktop early in the morning, plans visits and re-covers a sick cleaner's visits fast.
- **Supervisor (esihenkilö):** approves rule exceptions, holidays and escalated visits; often on a phone.
- **Cleaners:** on their own phones. See their day, accept offered visits, report sick, check in and out.

## Product Purpose

Vuorokone ("shift machine") plans Kotova Oy's recurring cleaning visits and covers sick days in minutes, without breaking working-time rules, while the office and every cleaner's phone stay in sync. It is free to use and runs on free tiers only.

## Scope and phases

0. Foundation: companies, roles, invitations, sign-in, real dates (done)
1. Plan the week: people details, customers, sites, agreements, week board, rules
2. Run the day: cleaner app, check-in, sick reports, coverage panel, offers, push
3. Close the loop: supervisor inbox, time records, reports, CSV exports, outbox
4. Go-live at Kotova: legal texts, GDPR tools, Swedish, training sandbox

## Constraints

- **Kotova Oy only**, single company in production; the database is multi-company so a training sandbox can live beside it.
- **Free:** no paid SMS, maps or AI services; no card on file anywhere.
- **Privacy:** no health details for absences; location off by default; profile photos optional and only added by the person.
- **Kotova's brand:** Kotova navy is used for the brand mark; the Kotova name and logo need Kotova's written permission before use in production.
- **Data:** development and tests use fictional people and `.example` addresses only.

## Product Principles

1. The broken day is visible at a glance and the next action is obvious.
2. Every recommendation is explained with the real rule behind it.
3. The database is the gate: every rule and permission is enforced there, the interface only mirrors it.
4. A phone is a first-class surface for cleaners.
5. Built like a native Apple app: calm, precise, accessible.

## Accessibility

WCAG 2.1 AA, checked automatically with axe on every main screen; touch targets of at least 44 px; full keyboard and screen-reader support; reduced motion respected.
