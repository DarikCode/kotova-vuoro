# Plan and progress

Vuorokone is built for Kotova Oy in five phases, plus a "later" list. Each phase ends at a gate Kotova's own staff must pass. As of 2 December 2026, Phases 0 and 1 and two of Phase 2's three slices are built; none of it is merged to `main` yet.

The full plan (24 sections: every feature, the rules, the data model, privacy, the free-tier budget) is the product plan doc: <https://claude.ai/artifact/DKvgRHMfDoEFTQvQHBbVNY>. This file is the short version that lives with the code. Update it in the same pull request as the work it describes.

**Status words:** *Done* = merged to `main`. *Built* = finished and tested, waiting in an open pull request. *Next* = the slice being worked on now. *Not started.*

## Roadmap

| Phase | What ships | Exit gate (Kotova must pass it) | Status |
| --- | --- | --- | --- |
| 0. Foundation | Company, roles, invitations, sign-in, real dates and time zones, row-level security tests | All roles isolated in database tests | Built ([#1](https://github.com/DarikCode/kotova-vuoro/pull/1)) |
| 1. Plan the week | People, customers, sites, agreements, week board, rules engine, publish | Kotova publishes a real week | Built ([#2](https://github.com/DarikCode/kotova-vuoro/pull/2), [#3](https://github.com/DarikCode/kotova-vuoro/pull/3), [#4](https://github.com/DarikCode/kotova-vuoro/pull/4)); gate not yet passed |
| 2. Run the day | Cleaner app, check-in, sick reports, coverage panel, offers, web push | Kotova covers sick days for 2 weeks in the app | Slices 1–2 built ([#5](https://github.com/DarikCode/kotova-vuoro/pull/5), [#6](https://github.com/DarikCode/kotova-vuoro/pull/6)); slice 3 next |
| 3. Close the loop | Supervisor inbox, time records, reports, CSV exports, customer outbox | Kotova exports one pay period to payroll | Not started |
| 4. Go-live at Kotova | Legal texts, GDPR tools, Swedish, training sandbox, staff training | All Kotova teams on it, running cost still 0 € | Not started |
| 5. Later | Invoicing export, customer page, week optimiser, integrations | — | Not planned yet |

Before any real data, staff or brand use: Kotova says yes, names a contact person and signs a data processing agreement. That has not happened yet; until then the app runs on fictional data only.

## Phase 0 — Foundation

| Slice | What it contains | Status |
| --- | --- | --- |
| Foundation | Supabase schema (companies, profiles, memberships, invitations, activity log), invite-only sign-up with email links, roles, real dates, design system, Finnish and English, tests in three layers | Built ([#1](https://github.com/DarikCode/kotova-vuoro/pull/1)) |

## Phase 1 — Plan the week

| Slice | What it contains | Status |
| --- | --- | --- |
| 1. Setup data | Areas and travel times, skills, cleaner work details, customers and sites (time windows, door codes, preferred and blocked cleaners) | Built ([#2](https://github.com/DarikCode/kotova-vuoro/pull/2)) |
| 2. Recurring visits | Agreements (weekly every 1–8 weeks, or nth/last weekday of the month), visits generated four weeks ahead nightly, week plan list | Built ([#3](https://github.com/DarikCode/kotova-vuoro/pull/3)) |
| 3. Week board | Board of cleaners × days, rules and ranking when assigning, written reasons for soft-rule exceptions, publishing to phones | Built ([#4](https://github.com/DarikCode/kotova-vuoro/pull/4)) |

Still open from the plan for this phase:

- [ ] Cleaners set their own availability (plan §6, §12)
- [ ] One-off visits from the office (plan §7; the database already accepts them)
- [ ] Day view of the board with a "now" line (plan §8)
- [ ] Conflicts panel listing every problem before publishing (plan §8; the board marks problems on each visit today)

## Phase 2 — Run the day

| Slice | What it contains | Status |
| --- | --- | --- |
| 1. Sick days | Database enforces every assignment rule; sick reports from the phone (dates only, never why); Today panel for visits without a cleaner; absences; cleaner's week view | Built ([#5](https://github.com/DarikCode/kotova-vuoro/pull/5)) |
| 2. Offers and check-in | Offer a visit to up to three who fit, first to accept wins (race-safe); check-in and check-out | Built ([#6](https://github.com/DarikCode/kotova-vuoro/pull/6)) |
| 3. Push notifications | Web push for new offers, published changes and sick reports; email fallback | Next |

Still open from the plan for this phase:

- [ ] Escalation outcomes: an outside substitute, or cancel and tell the customer (plan §10)
- [ ] Open shifts board and fairness in who gets offers (plan §11)
- [ ] Cleaner's day view works offline (plan §12, §21)
- [ ] "Open in maps" link on a visit (plan §12)

## Phase 3 — Close the loop

- [ ] Supervisor inbox: approve or reject overrides, absences and escalations (plan §13)
- [ ] Notification rules and quiet hours (plan §14)
- [ ] Customer notice drafts sent from the dispatcher's own phone or email, with templates (plan §15)
- [ ] Time records from check-ins, hour reports, CSV export for payroll (plan §16)
- [ ] Undo for the last action and per-visit history (plan §17)
- [ ] Settings and maintenance mode (plan §18)

## Phase 4 — Go-live at Kotova

- [ ] Privacy notice, terms and the data processing agreement in the app (plan §20)
- [ ] GDPR tools: export and erase a person's data, retention clean-up (plan §20)
- [ ] Swedish (plan §21)
- [ ] Training sandbox filled with fictional data (plan §5)
- [ ] CSV import of Kotova's current customers and schedule (plan §5)
- [ ] Optional profile photos, added only by the person (plan §6)
- [ ] Security review, staff training, all teams moved over

## Not in version 1.0

| Left out | Why | Earliest |
| --- | --- | --- |
| Payroll calculation and payslips | Legal complexity; export to existing payroll tools instead | Later, maybe never |
| Invoicing customers | Out of the scheduling core; export visit hours instead | Phase 5 |
| Paid SMS | Costs money per message | Only with a paid tier |
| Live route optimisation with maps | Paid APIs; the area travel table is enough | Phase 5, if a free option exists |
| Native iOS and Android apps | Store fees and review; the installed web app covers it | Not planned |
| Automatic optimiser for whole weeks | Hard problem; manual planning with rule checks first | Phase 5 |
| Customer self-service portal | Small firms talk to customers directly | Phase 5 |
| Integrations (accounting, payroll APIs) | Each needs maintenance; CSV first | Phase 5 |
| Chat between cleaners and office | Teams already use WhatsApp; a visit note is enough | Not planned |

## Open questions for Kotova

- [ ] Does Kotova Oy agree to build and pilot the real app, and who is the contact person?
- [ ] How many dispatchers, supervisors and cleaners, and in which areas?
- [ ] Which tools are used today for scheduling, hours and payroll, and what must be imported or exported?
- [ ] Which collective agreement applies, and which rest and overtime rules does it change?
- [ ] Should the hosting accounts be in Kotova's name from day one?
- [ ] May the app use Kotova's name and logo, or keep the colours-only rule?
- [ ] Where should the nightly encrypted backups live (free, EU-hosted)?
- [ ] Which email service's free tier, and is its sending region acceptable under GDPR?
- [ ] Should cleaners swap visits directly, with dispatcher approval?
- [ ] Is Swedish needed at launch?
- [ ] How long must working-time records be kept (default 3 years)?
- [ ] Is location checking at check-in wanted at all?
- [ ] Who at Kotova reviews the privacy notice and the data processing agreement?
