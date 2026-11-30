# Vuorokone

Demo siivousyrityksen työnjohdolle: kun siivooja sairastuu aamulla, Vuorokone näyttää heti kattamatta jääneet käynnit ja ehdottaa sääntöjen mukaiset sijaiset perusteluineen.

> **Demoympäristö.** Kaikki nimet, asiakkaat ja tiedot ovat keksittyjä. Sovellus ei ole yhteydessä Kotova Oy:n tai minkään muun yrityksen järjestelmiin, eikä se lähetä viestejä. Ei Kotova Oy:n virallinen palvelu.

**Tila:** rakenteilla (vaihe 1/14: projektipohja valmis).

- Demo: _lisätään julkaisun jälkeen_
- Demotunnukset: _lisätään vaiheessa 8_

## Käynnistys

Vaatii Node.js 22.12+ (suositus 24).

```bash
npm install
npm run dev        # http://localhost:5173
```

## Testit

```bash
npm test           # yksikkötestit (Vitest)
npm run typecheck  # TypeScript-tarkistus
npm run build      # tuotantoversio kansioon dist/
```

## Teknologiat

React 19 · Vite 8 · TypeScript 7 · Tailwind CSS 4 · shadcn/ui · Motion. Tulossa: Supabase (tietokanta, kirjautuminen, reaaliaikaisuus), Playwright (E2E-testit), PWA siivoojan sovellukselle.

## Ulkoasu

Värit ja fontit on otettu kotova.fi-sivuston yleisistä tyyliarvoista (tummansininen `#000C54`, vihreä `#61CE70`, Nunito Sans ja Roboto). Logoa, kuvia tai tekstejä ei ole käytetty. Kaikkien teksti- ja taustaväriparien kontrasti tarkistetaan automaattisesti testeissä (WCAG AA).

## Lisenssi

MIT
