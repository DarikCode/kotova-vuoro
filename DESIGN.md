# Design System: Vuorokone

First approved December 2026 in the "Vuorokone UI Design" canvas; moved to the dark style later that month. Tokens live in `src/styles/tokens.css`; `tests/unit/tokens.test.ts` checks every text and background pair against WCAG AA.

## North star

**Dark, calm and precise, like a good finance dashboard.** A near-black ground, panels lit softly from above, one blue accent, quiet greys and hairlines. Calm until something is wrong; then red says exactly what. (December 2026: the app moved from the light Apple style to this dark style; the sign-in page set the tone.)

## Colour

On dark, one blue can't be both readable text and a button carrying white text, so the accent and danger colours come in two: a light one for text and icons, a solid one for filled buttons.

| Token | Value | Use |
| --- | --- | --- |
| navy | #000C54 | Kotova brand mark only |
| accent | #9DB0FF | Links, selected items, accent text and icons |
| accent-solid | #3A57E8 | Filled buttons and filled marks, with white text |
| accent-soft | #1C2240 | Tinted buttons, planned visits, selected items |
| ground | #0C0D10 | Page background |
| sidebar | #08090B | The icon rail (on the phone: the black tab bar) |
| bg | #17181D | Panels (with a faint light-from-above sheen) |
| fill | #23242B | Gray buttons, pills, search fields |
| fill-strong | #2C2D35 | Segmented track, selected rail item, toasts |
| text | #F2F3F6 | Body text |
| muted | #A1A4AF | Secondary text, section headers, rail labels |
| danger / danger-solid | #FF8F96 / #D4293A | Sick, uncovered, destructive (text / filled) |
| warning | #F5B14C | Rule exceptions |
| success | #4CC987 | Small "covered" marks only |

Rules:
- **One filled button per area.** Everything else is tinted, gray or plain.
- **Red means broken or destructive**, never decoration. Orange means an exception. Green appears only as small "covered" marks, never as a large fill.
- **Colour never works alone:** every status also has words or an icon.

## Type

Proxima Nova only, loaded from Adobe Fonts (`src/lib/fonts.ts`, web project ID in `VITE_ADOBE_FONTS_PROJECT`). Adobe Fonts may not be self-hosted, so offline and until it loads the system font shows (San Francisco on Apple, Segoe UI on Windows).

| Style | Size / weight | Use |
| --- | --- | --- |
| Large title | 28 / semibold, −0.02em | Page titles |
| Title | 22 / bold | Dialog titles, profile name |
| Headline | 17 / semibold | Group and card titles |
| Body | 16 phone, 14–15 desktop | Text |
| Section header | 13 / semibold, muted | Above groups |

Times, durations and counts always use tabular numbers (the web project must include all OpenType features for this).

## Shape and depth

- Panels: 16 px radius, hairline ring (`shadow-group`), lit from above (`--panel-sheen`), no heavy shadows.
- Buttons and chips: fully rounded (capsules). Desktop buttons 40 px, phone buttons 50 px, touch targets at least 44 px.
- Only floating things get a real shadow (`shadow-float`): dialogs, menus, the coverage panel, toasts.

## Components (`src/components/ui`)

- **Button**: `filled`, `tinted`, `gray`, `plain`, `destructive`, `destructive-tinted`; sizes `sm`, `md`, `lg`, `icon`.
- **Group / GroupRow / SectionHeader / LargeTitle**: iOS inset grouped lists and page headers.
- **Field / Input / Select / CheckChip / Segmented**: labelled form controls; Segmented is Apple's segmented control.
- **Chip**: small status label with a tone.
- **Avatar**: profile photo, or initials on accent-soft.

## Layouts

- **Office (desktop):** a 100 px icon rail on `sidebar` with a small label under each icon (the selected one in a `fill-strong` circle, label white and semibold), and a slim top bar with pills for language and company and the profile avatar. Content up to 1280 px. On narrow screens the rail becomes a scrolling row on top.
- **Phone (cleaners):** a light theme of its own (`.theme-phone` in tokens.css, put on `<html>` while the phone app is open, so sheets and toasts follow): warm paper ground #F3F1EC, white cards with soft shadows, near-black text, black pill buttons and one bright orange (#FF5B1F, always with near-black text). Orange *text* uses the darker burnt orange #B93C0A.
  - Tab bar: a floating black pill. The open tab is an orange pill with its name; the others show only their icon (their names stay for screen readers).
  - Today: the date and company beside the avatar, a two-line headline ("Hei Aino," then the day's hours in orange), this week as seven calendar tiles (today black, dots for visits), then today's visits. The next visit, or the one under way, is the orange card with a black "Alkaa klo" pill and a black start button; the rest are white cards. A black card sums up the day with an orange progress ring.
  - Coming days and the week page show each day beside a calendar tile, with the visits in one white card (customer, time and address, duration pill). On the week page, tapping a day in the strip jumps to it.
  - Reporting sick is a quiet white row at the bottom: easy to find, never the main action.
- **Sign-in page:** a dark backdrop (#0B0D14) with three blurred colour glows (violet, magenta, teal) behind one frosted card up to 400 px. White text at 85–100 %, hints at 65 %, errors in #FFB3B3; fields are white at 6 % with a white 15 % border; the main button is the accent blue, the other ways to sign in are outline pills.

## Don't

- No gradients on surfaces beyond the faint panel sheen, no glass for decoration (the sign-in page is the one exception), no emoji as icons.
- No coloured bar down one side of a card.
- No Kotova logo, photographs or Kotova text without Kotova's written permission.
- No text below 4.5:1 contrast; `faint` (#6E717D) is for placeholders and chevrons only.
