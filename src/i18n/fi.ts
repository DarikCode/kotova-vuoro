/** Finnish UI texts (default language). `{name}` marks a value filled in at runtime. */
export const fi = {
  "app.name": "Vuorokone",
  "nav.label": "Päävalikko",
  "nav.home": "Vuorokone, etusivu",
  "nav.dispatcher": "Työnjohto",
  "nav.cleaner": "Siivooja",
  "nav.supervisor": "Esihenkilö",
  "nav.skip": "Siirry sisältöön",
  "footer.disclaimer": "Demo – ei Kotova Oy:n virallinen palvelu. Kaikki nimet ja tiedot ovat keksittyjä.",

  "lang.switch": "In English",
  "lang.switchLabel": "Vaihda kieli englanniksi",

  "home.eyebrow": "Vuorojen kattaminen",
  "home.title": "Sairastuminen klo 7. Katettu klo 7.02.",
  "home.lead":
    "Vuorokone näyttää työnjohdolle heti, mitkä käynnit jäivät kattamatta, ja ehdottaa sääntöjen mukaiset sijaiset perusteluineen.",
  "home.openDispatcher": "Avaa työnjohdon näkymä",
  "home.openCleaner": "Siivoojan sovellus",
  "home.statuses": "Käyntien tilat",
  "home.demoDay": "Demopäivä {date}, kello {time}",

  "page.comingInStep": "Rakennetaan vaiheessa {step}.",
  "page.notFound": "Sivua ei löytynyt",
  "page.notFoundHint": "Tarkista osoite.",
  "page.cleanerApp": "Siivoojan sovellus",

  "status.planned": "Suunniteltu",
  "status.covered": "Katettu",
  "status.uncovered": "Kattamatta",
  "status.warning": "Poikkeus",
  "status.moved": "Siirretty",
  "status.escalated": "Eskaloitu",

  "skill.basic": "perussiivous",
  "skill.windows": "ikkunat",
  "skill.moveout": "muuttosiivous",
  "skill.deep": "suursiivous",
  "skill.pets": "lemmikit",

  "rule.ABSENT": "Sairaana tänään",
  "rule.SKILL": "Puuttuu taito: {skills}",
  "rule.OVERLAP": "Päällekkäin klo {time} käynnin kanssa ({travel} min matka)",
  "rule.WEEKLY_LIMIT": "Viikkotunnit ylittyvät {amount}",
  "rule.DAILY_REST": "Lepoaikaa vain {amount} (vaaditaan 11 h)",

  "reason.travel": "{min} min matka",
  "reason.fromHome": "kotoa",
  "reason.knows": "tuntee asiakkaan",
  "reason.preferred": "asiakkaan toivoma",
  "reason.weekLeft": "{amount} viikkoa jäljellä",

  "error.NOT_FOUND": "Tietoa ei löytynyt. Päivitä sivu.",
  "error.NOT_ASSIGNABLE": "Käynti on jo käsitelty. Näkymä päivitettiin.",
  "error.RULE_BLOCKED": "Siivooja ei voi ottaa käyntiä: {reasons}",
  "error.OVERRIDE_REASON_REQUIRED": "Kirjoita poikkeukselle perustelu (vähintään 5 merkkiä).",
  "error.OUTSIDE_WORKDAY": "Aika on työpäivän (07–20) ulkopuolella.",
  "error.IN_THE_PAST": "Aika on jo mennyt.",
  "error.ALREADY_STARTED": "Käynti on jo alkanut.",
  "error.storage": "Selain ei salli tallennusta – muutokset säilyvät vain tämän välilehden ajan.",

  "log.sick": "{cleaner} ilmoitettiin sairaaksi",
  "log.sick_duplicate": "{cleaner} oli jo merkitty sairaaksi",
  "log.assign": "{visit} → {cleaner}",
  "log.assign_override": "{visit} → {cleaner} poikkeusluvalla: {text}",
  "log.shift": "{visit} siirrettiin {text}",
  "log.move_day": "{visit} siirrettiin toiselle päivälle",
  "log.escalate": "{visit} eskaloitiin esihenkilölle",
  "log.started_flagged": "{visit} oli jo alkanut – merkitty esihenkilölle",

  "action.undo": "Kumoa",
  "action.undone": "Viimeisin muutos kumottiin",
  "action.nothingToUndo": "Ei kumottavaa",
  "action.reset": "Nollaa demo",
  "action.resetConfirm": "Palautetaanko demo alkutilaan? Kaikki muutokset poistuvat.",
  "action.resetDone": "Demo palautettiin alkutilaan",
} as const;

export type MessageKey = keyof typeof fi;
