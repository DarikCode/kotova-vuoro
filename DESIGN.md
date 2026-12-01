---
name: Vuorokone
description: A calm, precise shift-repair board for a cleaning company, dressed only in Kotova's colours and fonts.
colors:
  kotova-navy: "#000c54"
  kotova-blue: "#213f80"
  kotova-green: "#61ce70"
  kotova-grey: "#54595f"
  blue-green-mix: "#418775"
  covered-green-text: "#1f7a2e"
  ground: "#f3f5fa"
  surface-white: "#ffffff"
  surface-tint: "#f7f8fc"
  surface-tint-2: "#eceff7"
  hairline: "#e1e5ee"
  hairline-strong: "#c9cfdd"
  ink: "#141b38"
  alarm-red: "#c62828"
  alarm-red-soft: "#fdecec"
  exception-amber: "#8a5000"
  exception-amber-soft: "#fff4e0"
  covered-soft: "#e8f8ea"
  planned-soft: "#eceff8"
  planned-line: "#c3c9e0"
typography:
  display:
    fontFamily: "Nunito Sans Variable, Roboto, ui-sans-serif, sans-serif"
    fontSize: "28px"
    fontWeight: 800
    lineHeight: "36px"
    letterSpacing: "-0.01em"
  headline:
    fontFamily: "Nunito Sans Variable, Roboto, ui-sans-serif, sans-serif"
    fontSize: "20px"
    fontWeight: 800
    lineHeight: 1.2
  title:
    fontFamily: "Nunito Sans Variable, Roboto, ui-sans-serif, sans-serif"
    fontSize: "16px"
    fontWeight: 800
    lineHeight: 1.2
  name:
    fontFamily: "Nunito Sans Variable, Roboto, ui-sans-serif, sans-serif"
    fontSize: "15px"
    fontWeight: 700
    lineHeight: 1.3
  body:
    fontFamily: "Roboto, ui-sans-serif, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Roboto, ui-sans-serif, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 500
    lineHeight: 1.4
    fontFeature: "tnum"
  micro:
    fontFamily: "Roboto, ui-sans-serif, system-ui, sans-serif"
    fontSize: "11px"
    fontWeight: 700
    lineHeight: 1.25
    fontFeature: "tnum"
rounded:
  control: "4px"
  block: "6px"
  band: "10px"
  card: "12px"
  grid: "16px"
  pill: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "20px"
  2xl: "24px"
components:
  button-primary:
    backgroundColor: "{colors.kotova-navy}"
    textColor: "{colors.surface-white}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "8px 16px"
    height: "44px"
  button-outline:
    backgroundColor: "{colors.surface-white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "8px 16px"
    height: "44px"
  button-outline-hover:
    backgroundColor: "{colors.surface-tint-2}"
  button-destructive:
    backgroundColor: "{colors.alarm-red}"
    textColor: "{colors.surface-white}"
    rounded: "{rounded.control}"
    height: "44px"
  status-counter:
    backgroundColor: "{colors.surface-white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "0 14px"
    height: "40px"
  status-counter-alert:
    backgroundColor: "{colors.alarm-red-soft}"
    textColor: "{colors.alarm-red}"
    rounded: "{rounded.pill}"
  shift-pill:
    backgroundColor: "{colors.surface-white}"
    textColor: "{colors.ink}"
    typography: "{typography.micro}"
    rounded: "{rounded.block}"
    padding: "0 6px"
  gap-pill:
    backgroundColor: "{colors.surface-white}"
    textColor: "{colors.alarm-red}"
    typography: "{typography.micro}"
    rounded: "{rounded.block}"
    padding: "0 6px"
  card:
    backgroundColor: "{colors.surface-white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.card}"
    padding: "12px"
  shell-bar:
    backgroundColor: "{colors.kotova-navy}"
    textColor: "{colors.surface-white}"
    height: "56px"
  avatar:
    rounded: "{rounded.pill}"
    size: "32px"
  input:
    backgroundColor: "{colors.surface-white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "0 12px"
    height: "44px"
---

# Design System: Vuorokone

## Overview

**Creative North Star: "The Calm Control Room"**

Vuorokone is one full-width schedule grid on a pale navy-tinted ground, held under a navy shell bar. The grid is the product: every cleaner is a lane, every visit is a small white pill sitting on a soft colour band, and a sick report breaks the day in place, as dashed red gaps on the sick cleaner's own row. Repair happens in a panel docked to the right of the grid, which stays visible the whole time. The craft bar is the polished scheduling products 7shifts and Homebase: dense, legible, quiet until something is wrong.

The palette is Kotova's own and nothing else: navy for structure and primary action, blue for the planned day, green strictly for "covered / OK / live", grey for secondary text. Red and amber exist only because the brand has no alarm colours, and they appear only where something is broken or needs an exception. Type is two voices: Nunito Sans at heavy weights for names and headings, Roboto with tabular numerals for times and counts.

Depth is shallow and deliberate. Work surfaces are white with hairline borders and the faintest lift; shift pills sit just above their bands; only the docked coverage panel casts a real shadow. Motion explains where things went (a visit slides from the sick row to its new cleaner) and never decorates.

**Key Characteristics:**
- One full-width grid; the schedule is never hidden while deciding about it.
- Kotova colours and fonts only; no Kotova logo, photographs or text; the demo footer always stays.
- Colour is semantic: green = covered, red = uncovered or sick, amber = exception, blue = planned.
- Hairlines instead of nested boxes; one real shadow, on the docked panel.
- Every time and count is tabular; every target is at least 44px.
- Finnish by default, with an FI/EN toggle that names the other language in that language.

## Colors

A restrained navy-and-white work palette with Kotova green reserved for good news and two added alarm hues for bad news.

### Primary
- **Kotova Navy** (kotova-navy): the shell bar, primary buttons, H1s, the "now" line and now chip on the grid, the moving-out service badge. In dark theme the primary role shifts to a light periwinkle (#8fa2ff) while the shell bar stays navy (#0b1446).

### Secondary
- **Kotova Blue** (kotova-blue): the planned day. Focus rings (2px outline, 2px offset), the "Suunniteltu" counter marker, the basic-cleaning and pets service badges, "offer sent" text, text selection tint at 22%.
- **Blue-Green Mix** (blue-green-mix): an even mix of Kotova Blue and Kotova Green, used only as the deep-clean service badge and as one of the four lane bands. It is the one derived hue the system allows.

### Tertiary
- **Kotova Green** (kotova-green): "covered / OK / live" and nothing else. The live dot, the "Katettu" counter marker, the window-cleaning badge (with navy text), the ring on a newly covered pill (at 30%).
- **Covered Green Text** (covered-green-text): the AA-safe darker green for green words on white: "Live", "Paras vaihtoehto", "all done" states, the check-out button.

### Neutral
- **Ground** (ground): the page behind the white work surfaces.
- **Surface White** (surface-white): cards, the grid, pills, panel, inputs, footer.
- **Surface Tint / Tint 2** (surface-tint, surface-tint-2): disclosure bodies, the legend strip, hover fills on outline and ghost buttons, the past-time shade on the grid (at 50%).
- **Hairline / Hairline Strong** (hairline, hairline-strong): all dividers and card borders; strong for outline buttons and the panel edge.
- **Ink** (ink): body text, a navy-black rather than pure black.
- **Kotova Grey** (kotova-grey): secondary text, axis labels, hints, captions.
- **Planned Soft / Planned Line** (planned-soft, planned-line): planned blocks in the candidate day strip and in phone list rows, the offer card's halo.

### Alarm (added; the brand has none)
- **Alarm Red / Soft** (alarm-red, alarm-red-soft): uncovered visits, the sick row, the "Kattamatta" counter when above zero, destructive actions.
- **Exception Amber / Soft** (exception-amber, exception-amber-soft): rule exceptions (overrides), escalations, warnings, reconnecting status.
- **Covered Soft** (covered-soft): the fill behind a candidate's proposed slot and "sick report received" confirmation.

### Named Rules
**The Green Means Covered Rule.** Kotova Green and its text variant appear only for covered, OK, live or done. Never as decoration, never as a generic accent or a link colour.

**The Alarm Only When Broken Rule.** Red appears only when something is uncovered, sick or about to be destroyed; the "Kattamatta" counter is neutral at zero and turns red only above zero.

**The Kotova Palette Only Rule.** New hues are not introduced. Anything beyond navy, blue, green, grey and the two alarm families must be a mix of them (as Blue-Green Mix is). Every text/background pair stays at WCAG AA in both themes.

## Typography

**Display Font:** Nunito Sans Variable (with Roboto, ui-sans-serif)
**Body Font:** Roboto 400/500/700 (with ui-sans-serif, system-ui)

**Character:** Nunito Sans at 700 to 800 gives names and headings a friendly, rounded weight; Roboto carries the working text and every number, always with tabular numerals so times line up in columns.

### Hierarchy
- **Display** (Nunito Sans 800, 28px / 36px, -0.01em, Kotova Navy): the one H1 per view (Työnjohto, Esihenkilö, the cleaner's name, login title).
- **Headline** (Nunito Sans 800, 20px): the visit time in the coverage panel and on cleaner phone cards; supervisor figures at 22px.
- **Title** (Nunito Sans 800, 16px): section heads, the uncovered alert heading, panel title.
- **Name** (Nunito Sans 700, 15px): a person or customer as the subject of a row or card.
- **Body** (Roboto 400, 14px / 1.5): working text, hints, list rows.
- **Label** (Roboto 500, 12 to 13px, tabular): counter labels, axis hours, meta lines, chips.
- **Micro** (Roboto 700, 11px, tabular): the time and customer inside a shift pill; 10px only for the now chip and day-strip axis.

### Named Rules
**The Tabular Time Rule.** Every time, duration and count uses tabular numerals. No exceptions on any surface.

**The Two Voices Rule.** Nunito Sans is for names and headings at 700 or heavier; Roboto is for everything else. Nunito Sans never sets body copy, and no third family is introduced.

## Layout

The app is a sticky 56px navy shell bar, a main column up to 1600px wide (12px gutters on phones, 24px from 640px), and a white footer carrying the demo disclaimer. Vertical rhythm between blocks is 20px on phones and 24px on desktop; inside cards, padding is 12px for dense items and 16px for sections.

The dispatcher view stacks a header row (H1, date and "klo 07:00", live status, pill counters and Undo on the right), one slim alert row when visits are uncovered, then the grid at full width. The grid has a 272px people column (avatar, name, hours today and left this week) and a 07 to 20 hour axis; each lane is 64px tall with a soft colour band inset 6px horizontally and 7px vertically. A navy now line crosses every lane and the past is shaded. A legend strip under the grid explains the service letters.

The coverage panel docks to the right at 480px wide from the shell bar down, so the grid stays visible and readable beside it. On phones it becomes a full-width sheet and the grid becomes a per-cleaner list; the shell's tabs drop to a second row of equal-width tabs. Supervisor uses a 1152px column with a two-up grid from 1024px; the cleaner phone view is a single 448px column of cards.

**The Schedule Stays Visible Rule.** No decision UI covers the grid on desktop. Panels dock beside it; dialogs are reserved for confirmations that need a written reason.

## Elevation & Depth

A hybrid: tonal layering does most of the work (pale ground, white surfaces, tinted bands) and shadows are faint, navy-tinted and few. Cards carry a barely visible lift; shift pills sit just above their bands and lift further on hover; the docked coverage panel is the one element with a real floating shadow.

### Shadow Vocabulary
- **Card rest** (`box-shadow: 0 1px 2px rgb(0 12 84 / 0.05), 0 1px 0 rgb(0 12 84 / 0.02)`): every `.card` surface.
- **Pill rest** (`box-shadow: 0 1px 2px rgb(0 12 84 / 0.08), 0 2px 6px -2px rgb(0 12 84 / 0.10)`): shift pills on the grid.
- **Lift** (`box-shadow: 0 6px 18px -8px rgb(0 12 84 / 0.25)`): a shift pill on hover; a softer variant marks the best candidate card.
- **Panel** (`box-shadow: 0 12px 32px -12px rgb(0 12 84 / 0.28), 0 2px 6px rgb(0 12 84 / 0.06)`): the docked coverage panel only.

### Named Rules
**The One Floating Thing Rule.** Only the docked panel floats. Cards and pills stay within a few pixels of the surface; no other element gets a panel-strength shadow.

**The Navy Shadow Rule.** Shadows are tinted with Kotova Navy (rgb 0 12 84), never neutral black.

## Shapes

Soft, small corners that grow with the size of the container: 4px for controls (buttons, inputs, letter badges at 4 to 5px), 6px for shift pills, 10px for lane bands and disclosures, 12px for cards, 16px for the grid surface. Pills (counters, visit chips, status chips) and avatars are fully round. Borders are 1px hairlines; the only dashed line in the system is red and means "uncovered". The candidate day strip uses a 2px solid border on the proposed slot (green when eligible, amber when it needs an exception).

**The Dashed Means Missing Rule.** A dashed red outline is reserved for an uncovered visit or its marker. No other element uses a dashed border.

## Components

### Buttons
Compact, flat and confident; a 1px press-down on active.
- **Shape:** gently squared (4px), 600 weight, 14px.
- **Primary:** Kotova Navy fill, white text; hover at 90% opacity. Used once per decision (Aloita kattaminen, Hyväksy for the best candidate).
- **Outline:** white fill, strong hairline border, ink text; hover fills Surface Tint 2. The default for secondary actions (Undo, other candidates, move/escalate options). Exception variants recolour border and text to amber; reject/cancel variants hover to Alarm Red Soft.
- **Destructive:** Alarm Red fill, white text (report sick confirmation).
- **Ghost:** no fill; hover Surface Tint 2.
- **Hover / Focus:** 150ms colour transitions; focus is a 3px ring in Kotova Blue at 50% plus the global 2px Kotova Blue outline.
- **Sizing:** every interactive button is at least 44px tall; phone primary actions are 48px and full width.

### Chips
- **Status counter:** 40px full-round pill, white with hairline, a 10px square marker in the state's colour, the number in Nunito Sans 800 16px with a sliding digit animation, the label in Kotova Grey. Turns Alarm Red Soft with red text when uncovered is above zero. The markers double as the grid's colour legend.
- **Uncovered visit chip:** 44px full-round pill in Alarm Red Soft at 50% with a red hairline, dashed red marker, bold tabular time and customer name. Opens the panel on that visit.
- **Small status tag:** 4px corner, 11px semibold (e.g. "Paras vaihtoehto" in Covered Green Text on Covered Soft; "Sairas" in red).

### Cards / Containers
- **Corner Style:** 12px.
- **Background:** Surface White on the Ground.
- **Shadow Strategy:** Card rest (see Elevation).
- **Border:** 1px hairline; tinted by state when a card carries one (red at 30% for the uncovered alert row, amber at 35% for an override candidate, navy at 35% for the best candidate).
- **Internal Padding:** 12px for candidate and picker cards, 16px for sections and phone visit cards. Lists inside cards are divided by hairlines, never nested cards.

### Inputs / Fields
- **Style:** white fill, 1px hairline, 4px corner, 44px tall, 16px text on phones, 12px side padding.
- **Focus:** the global 2px Kotova Blue outline with 2px offset.
- **Labels:** 14px medium, above the field.

### Navigation
- **Shell bar:** 56px Kotova Navy, text wordmark "Vuorokone" in Nunito Sans 800 19px with a small outlined DEMO tag, tabs in Roboto 500 14px at 70% white, active tab full white with a 2px white underline. Right side: language toggle (labelled in the other language), user initials and role, sign out; all 44px targets on a 10% white hover.
- **Phones:** tabs move to a second row of equal-width 44px tabs with an inset 2px white underline for the active one.

### Avatar
- **Style:** full-round initials, 32px (24px small), Nunito Sans 700. The tint is fixed per person by name hash so a person looks the same on every screen; muted avatars use Surface Tint 2 and Kotova Grey.

### Shift Pill (signature)
The unit of the grid. A white 6px-corner pill positioned by time on the cleaner's lane, inset 10px top and bottom, with a 20px letter badge (5px corner, Nunito Sans 800 10px) coloured by the visit's main service, then the time in bold 11px tabular and the customer in 11px Kotova Grey. States: exception = amber border and amber warning badge; newly covered = green border plus a 2px green ring at 30%; uncovered = white pill with a dashed red outline and a red "!" badge, which is a button that opens coverage. Pills move between lanes with a spring (stiffness 420, damping 38) so the dispatcher sees where a visit went.

### Candidate Day Strip (signature)
Inside each candidate card in the coverage panel: a 20px Surface Tint 2 track spanning 07 to 19, the candidate's existing visits as Planned Soft blocks, and the uncovered visit dropped into its slot with a 2px border (green if eligible, amber if it needs an exception), with a 10px tabular hour axis below. It is the reason a suggestion can be trusted, not a score.

### Coverage Panel
Docked, 480px, from below the shell bar to the bottom of the viewport; strong hairline left edge and the panel shadow. Header carries the panel title, "Käynti n/total" stepper and close, then the current visit (dashed red marker, 20px time, customer, district, required service, previous cleaner). Body: "offer to top 3" outline action, recommended candidates, then candidates that need an exception under an amber heading, then a disclosure for excluded cleaners with their reasons.

## Do's and Don'ts

### Do:
- **Do** use only Kotova Navy, Kotova Blue, Kotova Green and Kotova Grey, plus the two alarm families and mixes of the brand hues; and only Nunito Sans and Roboto.
- **Do** keep the "Demo – ei Kotova Oy:n virallinen palvelu" footer on every view, and ship every string in Finnish and English.
- **Do** show times, durations and counts in tabular numerals.
- **Do** keep every interactive target at least 44px (48px for primary phone actions).
- **Do** keep the schedule grid visible while deciding: dock panels beside it.
- **Do** explain each candidate with the real rule or fact (travel time, hours left, known customer) next to an icon that has a text label.
- **Do** give every motion a reduced-motion fallback; the global rule cuts animations and transitions to 0.01ms.

### Don't:
- **Don't** use the Kotova logo, Kotova photographs or Kotova text anywhere.
- **Don't** use Kotova Green for anything other than covered, OK, live or done.
- **Don't** use red or a dashed outline unless something is uncovered, sick or destructive.
- **Don't** build pastel KPI tiles, cards inside cards, or a centred column of boxes; divide with hairlines.
- **Don't** put a tutorial or guide on top of the work; the demo guide is a toggle beside the date.
- **Don't** use decorative icons; an icon always sits next to a text label or carries an accessible name.
- **Don't** give anything but the docked panel a floating shadow.
