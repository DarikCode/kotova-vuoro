---
version: 1
slug: "src-app-dispatcher-dispatcherpage-tsx"
primary_target: "src/app/dispatcher/DispatcherPage.tsx"
related_targets: ["src/app/AppLayout.tsx"]
---

# Dispatcher board (Työnjohto) and coverage panel

Scope: `/tyonjohto` route (DispatcherPage, Toolbar, UncoveredLane, Timeline, CleanerCards, VisitBlock, CoveragePanel, CandidateCard, NoCandidateOptions, OfferBox) plus the shared shell (AppLayout header) it sits in. Mode: Operate. Sample screen for user approval before the rest of the app follows.

Audience and task: the dispatcher at 06:30–08:00, on the phone, re-covering a sick cleaner's visits. Also Kotova reviewers judging craft. Constraints: Kotova colours/fonts only, no logo/photos/Kotova text, demo footer stays, FI/EN, e2e accessible names keep working.

## Direction contract

THESIS: The day is one full-width schedule grid, at the craft level of 7shifts and Homebase. A sick report breaks the grid in place (dashed red gaps on the sick cleaner's own row) and the repair happens in a panel docked beside the grid, which stays visible. Refuses the category-template dashboard: pastel KPI tiles, cards inside cards in a centred column, a tutorial on top of the work.

OWN-WORLD: Navy #000C54 shell bar and primary buttons; white work surface on a pale navy-tinted ground; hairline dividers instead of nested boxes; radii 6px for small controls, 8px for shift pills, 12px for cards; depth in three steps: a barely-there card shadow, a raised shift-pill shadow, and the docked panel's float (the user's 7shifts pin asks for that raised, soft-depth look). Raised by the user's 7shifts reference screenshot (pinned in their words: "i need the style smth like that ... smth with wow effect"): each cleaner's lane carries a soft colour band from the palette (blue, green, navy, blue-green mix), shifts are white raised pills with a letter badge for the visit type (perussiivous, ikkunat, muuttosiivous, suursiivous, lemmikit) and a legend under the grid; exception pills get an amber badge and border, newly covered a green ring, uncovered = white pill with a dashed red outline and a red "!" badge. Status counters are pill indicators above the grid. Kotova green only means "covered / OK / live" (never a visit-type badge). Initials avatars with a fixed per-person tint. Nunito Sans 700–800 for names and headings; Roboto with tabular numerals for times and counts; no decorative icons.

STORY: Paula sees at once how many visits are uncovered and where they sit in the day, starts coverage from the alert row or by clicking a gap, and decides each visit while seeing the candidate's day; the grid fills back in as she works.

FIRST VIEWPORT: 56px navy bar (text wordmark, tabs, language, user). Header row: H1 "Työnjohto", date and "klo 07:00", live status, a compact stat strip (Kattamatta red only when above zero, Katettu, Poikkeus, Suunniteltu) and Kumoa on the right. When visits are uncovered, one slim alert row: count, one chip per visit, primary "Aloita kattaminen". Below, the grid fills the width: 240px people column with avatar, name, hours; 07–20 hour axis; now line with the past shaded.

FORM: category standard played straight (canon; scheduling grid as in 7shifts/Homebase). Signature move: the candidate day strip, a mini timeline of each candidate's day with the uncovered visit dropped into its gap. seed: none (pinned) — user: "the concurents I like https://www.7shifts.com/, https://www.joinhomebase.com/"; tone chosen: "Calm, precise control room".

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
