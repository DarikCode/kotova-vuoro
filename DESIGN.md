# Design System: Vuorokone

Approved December 2026 in the "Vuorokone UI Design" canvas. Tokens live in `src/styles/tokens.css`; `tests/unit/tokens.test.ts` checks every text and background pair against WCAG AA.

## North star

**Kotova navy at heart, built like a native Apple app.** One accent colour, quiet greys, white groups on a grey background divided by hairlines, large bold titles. Calm until something is wrong; then red says exactly what.

## Colour

| Token | Value | Use |
| --- | --- | --- |
| navy | #000C54 | Kotova brand mark only |
| accent | #1F3FBF | The one action colour: filled buttons, links, selection |
| accent-soft | #EBEFFC | Tinted buttons, planned visits, selected items |
| ground | #F2F3F7 | Grouped background |
| bg | #FFFFFF | Content groups |
| fill | #EEF0F4 | Gray buttons, search fields |
| text | #0B1033 | Body text |
| muted | #5B6175 | Secondary text, section headers |
| danger | #D70015 | Sick, uncovered, destructive |
| warning | #A35200 | Rule exceptions |
| success | #1A7F37 | Small "covered" marks only |

Rules:
- **One filled button per area.** Everything else is tinted, gray or plain.
- **Red means broken or destructive**, never decoration. Orange means an exception. Green appears only as small "covered" marks, never as a large fill.
- **Colour never works alone:** every status also has words or an icon.

## Type

Inter only, used like Apple's San Francisco.

| Style | Size / weight | Use |
| --- | --- | --- |
| Large title | 34 / bold, −0.025em | Page titles |
| Title | 22 / bold | Dialog titles, profile name |
| Headline | 17 / semibold | Group and card titles |
| Body | 16 phone, 14–15 desktop | Text |
| Section header | 13 / semibold, muted | Above groups |

Times, durations and counts always use tabular numbers.

## Shape and depth

- Groups: 16 px radius, hairline ring (`shadow-group`), no heavy shadows.
- Buttons and chips: fully rounded (capsules). Desktop buttons 40 px, phone buttons 50 px, touch targets at least 44 px.
- Only floating things get a real shadow (`shadow-float`): dialogs, menus, the coverage panel, toasts.

## Components (`src/components/ui`)

- **Button**: `filled`, `tinted`, `gray`, `plain`, `destructive`, `destructive-tinted`; sizes `sm`, `md`, `lg`, `icon`.
- **Group / GroupRow / SectionHeader / LargeTitle**: iOS inset grouped lists and page headers.
- **Field / Input / Select / CheckChip / Segmented**: labelled form controls; Segmented is Apple's segmented control.
- **Chip**: small status label with a tone.
- **Avatar**: profile photo, or initials on accent-soft.

## Layouts

- **Office (desktop):** Mac-style sidebar on `sidebar` (#F7F8FB) with the selected item in accent-soft-2; content up to 1200 px. On narrow screens the menu becomes a scrolling row on top.
- **Phone (cleaners):** single column up to 480 px, large title, frosted tab bar at the bottom (Today, Week, Me).
- **Sign-in page (the one dark screen):** a dark backdrop (#0B0D14) with three blurred colour glows (violet, magenta, teal) behind one frosted card up to 400 px. White text at 85–100 %, hints at 65 %, errors in #FFB3B3; fields are white at 6 % with a white 15 % border; the main button is the accent blue, the other ways to sign in are outline pills. Everything after sign-in stays light.

## Don't

- No gradients on surfaces, no glass for decoration, no emoji as icons. (The sign-in page is the one exception, above.)
- No coloured bar down one side of a card.
- No Kotova logo, photographs or Kotova text without Kotova's written permission.
- No text below 4.5:1 contrast; `faint` (#8A90A2) is for placeholders and chevrons only.
