import type { MessageKey } from "@/i18n/fi";

/** English UI texts. Typed against the Finnish keys, so a missing key fails the build. */
export const en: Record<MessageKey, string> = {
  "app.name": "Vuorokone",
  "nav.label": "Main menu",
  "nav.home": "Vuorokone, home",
  "nav.dispatcher": "Dispatcher",
  "nav.cleaner": "Cleaner",
  "nav.supervisor": "Supervisor",
  "nav.skip": "Skip to content",
  "footer.disclaimer": "Demo – not an official Kotova Oy service. All names and data are fictional.",

  "lang.switch": "Suomeksi",
  "lang.switchLabel": "Switch language to Finnish",

  "home.eyebrow": "Shift coverage",
  "home.title": "Sick at 7:00. Covered by 7:02.",
  "home.lead":
    "Vuorokone shows the dispatcher at once which visits are left uncovered and suggests rule-checked replacements, with the reasons.",
  "home.openDispatcher": "Open dispatcher view",
  "home.openCleaner": "Cleaner app",
  "home.statuses": "Visit statuses",
  "home.demoDay": "Demo day {date}, time {time}",

  "page.comingInStep": "Built in step {step}.",
  "page.notFound": "Page not found",
  "page.notFoundHint": "Check the address.",
  "page.cleanerApp": "Cleaner app",

  "status.planned": "Planned",
  "status.covered": "Covered",
  "status.uncovered": "Uncovered",
  "status.warning": "Override",
  "status.moved": "Moved",
  "status.escalated": "Escalated",

  "skill.basic": "basic cleaning",
  "skill.windows": "windows",
  "skill.moveout": "move-out cleaning",
  "skill.deep": "deep cleaning",
  "skill.pets": "pets",

  "rule.ABSENT": "Off sick today",
  "rule.SKILL": "Missing skill: {skills}",
  "rule.OVERLAP": "Clashes with the {time} visit ({travel} min travel)",
  "rule.WEEKLY_LIMIT": "Weekly hours exceeded by {amount}",
  "rule.DAILY_REST": "Only {amount} of rest (11 h required)",

  "reason.travel": "{min} min travel",
  "reason.fromHome": "from home",
  "reason.knows": "knows the customer",
  "reason.preferred": "customer's preferred cleaner",
  "reason.weekLeft": "{amount} left this week",

  "error.NOT_FOUND": "Not found. Please reload the page.",
  "error.NOT_ASSIGNABLE": "This visit has already been handled. The view was refreshed.",
  "error.RULE_BLOCKED": "This cleaner can't take the visit: {reasons}",
  "error.OVERRIDE_REASON_REQUIRED": "Write a reason for the override (at least 5 characters).",
  "error.OUTSIDE_WORKDAY": "The time is outside the working day (07–20).",
  "error.IN_THE_PAST": "That time has already passed.",
  "error.ALREADY_STARTED": "The visit has already started.",
  "error.storage": "This browser blocks saving – changes last only while this tab is open.",

  "log.sick": "{cleaner} reported sick",
  "log.sick_duplicate": "{cleaner} was already marked sick",
  "log.assign": "{visit} → {cleaner}",
  "log.assign_override": "{visit} → {cleaner} with an override: {text}",
  "log.shift": "{visit} moved {text}",
  "log.move_day": "{visit} moved to another day",
  "log.escalate": "{visit} escalated to the supervisor",
  "log.started_flagged": "{visit} had already started – flagged for the supervisor",

  "action.undo": "Undo",
  "action.undone": "Last change undone",
  "action.nothingToUndo": "Nothing to undo",
  "action.reset": "Reset demo",
  "action.resetConfirm": "Reset the demo to its starting state? All changes will be lost.",
  "action.resetDone": "Demo reset to its starting state",
};
