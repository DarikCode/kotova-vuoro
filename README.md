<div align="center">

# Vuorokone

**Siivousyrityksen vuorosuunnittelu ja sairaspäivien paikkaus: viikko suunnitellaan yhdellä taululla, ja sairastuneen siivoojan käynnit saavat uuden tekijän minuuteissa. Työaikasäännöt tarkistaa tietokanta.**

Minidemo siivousvuorojen toiminnanohjaukseen · joulukuu 2026

**[Avaa demo](https://vuorokone-app.pages.dev)** · [Esittely](https://vuorokone.pages.dev/presentation/) · [Esittely PDF:nä](https://vuorokone.pages.dev/presentation/vuorokone-esittely.pdf) · [Järjestelmäkuvaus](https://vuorokone.pages.dev/system-design/) · [In English](README.en.md)

<br>

<img src="docs/demo/sick-day.gif" alt="Sairaspäivä alusta loppuun: Aino ilmoittaa sairastuvansa puhelimella, toimisto näkee käynnin ilman tekijää, valitsee Leenan sopivuuspisteiden perusteella, ja käynti on heti Leenan puhelimessa" width="100%">

<sub>Sairaspäivä alusta loppuun oikeassa sovelluksessa: puhelin → toimisto → korvaajan puhelin.</sub>

</div>

## Palautus lyhyesti

| Pyydetty | Missä |
| --- | --- |
| Demolinkki | **https://vuorokone-app.pages.dev**: toimii tietokoneella ja puhelimella |
| Tunnukset (vain demoon) | Alla kohdassa [Demo ja tunnukset](#demo-ja-tunnukset) |
| Lähdekoodi | Tämä koodivarasto. ZIP: **Code → Download ZIP** |
| Käynnistysohje | [Käynnistys omalla koneella](#käynnistys-omalla-koneella) |
| Kuvaus | [Ongelma](#ratkaistu-ongelma) · [Valinnat](#tärkeimmät-valinnat) · [Testaus](#testaus) · [Keskeneräistä](#keskeneräistä-ja-rajoitukset) |

## Demo ja tunnukset

Demo pyörii erillisessä demoympäristössä, jossa on vain kuvitteellista tietoa. Siinä on keksitty yritys, 20 siivoojaa, 16 asiakasta ja valmiiksi suunniteltu viikko. Oikeita henkilötietoja, luottamuksellista aineistoa tai yhteyksiä yritysjärjestelmiin ei ole.

**Kirjautuminen:**

1. Avaa https://vuorokone-app.pages.dev.
2. Pidä **Sähköposti**-välilehti valittuna ja kirjoita osoite ja salasana.
3. Paina **Kirjaudu sisään**.

Kieli vaihtuu oikean yläkulman napista.

**Salasana kaikille demotunnuksille: `vuoro-demo-2026`**

| Tunnus | Henkilö | Rooli | Avautuu |
| --- | --- | --- | --- |
| `owner@vuorokone.example` | Paula Paavola | omistaja, ylläpitäjä, työnjohtaja | toimiston sovellus, kaikki toiminnot |
| `supervisor@vuorokone.example` | Olli Ojala | esihenkilö | toimiston sovellus |
| `aino@vuorokone.example` | Aino Lehtinen | siivooja, ma–pe | puhelinsovellus |
| `leena@vuorokone.example` | Leena Mäkinen | siivooja | puhelinsovellus |

Muut 18 siivoojaa kirjautuvat samalla tavalla, esimerkiksi `mirja@vuorokone.example`, `jussi@vuorokone.example` tai `grace@vuorokone.example`.

Demossa ei lähetetä sähköpostia, joten kirjautumislinkki ei toimi. Käytä salasanaa.

### Kokeile: sairaspäivä alusta loppuun (5 min)

Avaa kaksi ikkunaa, esimerkiksi puhelin ja tietokone tai tavallinen ja yksityinen selainikkuna. Kokeile arkipäivänä, jolloin Ainolla on käyntejä.

1. **Puhelin, Aino** (`aino@vuorokone.example`). **Tänään**-näkymässä ovat päivän käynnit aikajanalla. Paina **Ilmoita sairaaksi**, valitse **Tänään** ja paina **Ilmoita**. Syytä ei kysytä.
2. **Tietokone, omistaja** (`owner@vuorokone.example`).
   - **Tänään**-näkymässä Aino näkyy poissaolevana, ja hänen käyntinsä on ilman tekijää.
   - Paina **Etsi tekijä**. Työkaverit on järjestetty sopivuuspisteiden mukaan, ja jokaisen kohdalla näkyy, mitkä säännöt täyttyvät ja mitkä eivät.
3. **Valitse sopivin**, esimerkkidatassa yleensä Leena Mäkinen. Toinen tapa: **Tarjoa** käynti enintään kolmelle, jolloin ensimmäinen hyväksyjä saa sen.
   - Tänään-näkymästä tehty valinta menee puhelimeen heti.
   - Viikkosuunnitelmassa tehdyt muutokset lähtevät vasta, kun painat **Julkaise**.
4. **Puhelin, Leena** (`leena@vuorokone.example`).
   - Käynti on Leenan **Tänään**-näkymässä.
   - **Aloita käynti** kirjaa sisään ja **Merkitse valmiiksi** ulos.
   - Tunnit näkyvät toimiston **Tunnit ja raportit** -sivulla.

**Lisää kokeiltavaa:**
- **Omistajana:**
  - **Asiakkaat**: kohteet, ovikoodit ja toistuvat käynnit.
  - **Henkilöt**: roolit, kutsut ja kuvat.
  - **Lähtevät**: asiakasviestit asiakkaan kielellä.
  - **Asetukset**: alueet, taidot, matka-ajat ja muutosloki.
- **Siivoojana:** **Viikko** ja **Minä** (oma kuva, kieli ja salasana).

## Ratkaistu ongelma

Siivousyritys tekee satoja toistuvia käyntejä viikossa, ja lähes joka aamu joku sairastuu. Silloin työnjohtaja soittelee ympäriinsä ja yrittää muistaa samalla, kuka osaa minkäkin kohteen ja kenellä on vielä tunteja jäljellä. Kenenkään lepoaika ei saa myöskään rikkoutua. Virheet näkyvät vasta palkanlaskennassa tai asiakkaan ovella.

Vuorokone kattaa molemmat päät:

- **Perustyönkulku: viikon suunnittelu ja julkaisu.**
  - Toistuvat käynnit syntyvät asiakassopimuksista automaattisesti joka yö, neljä viikkoa eteenpäin.
  - Työnjohtaja jakaa käynnit yhdellä taululla. Jokaisen siivoojan tunnit näkyvät suhteessa viikkorajaan.
  - Valmis viikko julkaistaan siivoojien puhelimiin.
- **Poikkeustilanne: sairastuminen.**
  - Siivooja ilmoittaa sairastumisesta puhelimella kahdella napautuksella.
  - Toimisto näkee avoimet käynnit heti. Järjestelmä ehdottaa sopivimmat korvaajat ja kertoo, mitkä säännöt kukin täyttää.
  - Käynti siirtyy valitulle tai sille, joka hyväksyy tarjouksen ensimmäisenä.
- **Muut poikkeukset käsitellään myös:**
  - sääntörikkeet: pakollinen sääntö estää, joustavan voi ohittaa perustelulla, joka jää lokiin;
  - kaksi samanaikaista hyväksyjää: vain toinen saa käynnin;
  - vanhentunut tarjous;
  - julkaisematon muutos;
  - kesäaikasiirtymä.

<table>
<tr>
<td width="50%"><img src="docs/presentation/img/office-week.jpg" alt="Viikkosuunnitelma: siivoojat riveinä, päivät sarakkeina ja tunnit suhteessa viikkorajaan"></td>
<td width="50%"><img src="docs/presentation/img/office-assign.jpg" alt="Käynnin jakaminen: työkaverit sopivuuspisteiden mukaan ja säännöt, jotka kukin täyttää"></td>
</tr>
<tr>
<td><sub><b>Viikkosuunnitelma.</b> Siivoojat riveinä, ja jokaisella tunnit suhteessa viikkorajaan.</sub></td>
<td><sub><b>Käynnin jakaminen.</b> Sopivimmat ensin, ja jokaisen kohdalla näkyy, mitkä säännöt täyttyvät.</sub></td>
</tr>
</table>

## Tärkeimmät valinnat

| Valinta | Miksi |
| --- | --- |
| **Säännöt tietokannassa** (PostgreSQL, rivitason tietoturva, tarkistavat funktiot) | Mikään näkymä tai suora API-kutsu ei voi ohittaa niitä. Jokainen muutos kulkee funktion kautta, joka tarkistaa roolin ja kirjaa lokin. |
| **Pakolliset ja joustavat säännöt erikseen** | Pakolliset estävät: taito puuttuu, siivooja on estetty kohteesta, työsuhde ei ole voimassa, siivooja on poissa tai käynnit menevät päällekkäin. Joustavat (viikko- ja päiväraja, 11 tunnin lepo) voi ohittaa perustelulla, koska arjessa niin joskus on pakko tehdä. |
| **Sopivuuspisteet 0–100** | Matka 50, tuttuus kohteesta 25, tuntien tasapaino 25. Työnjohtaja näkee, miksi joku on listan kärjessä, eikä vain sitä, että on. |
| **Suunnittelu ja julkaisu erillään** | Keskeneräinen suunnitelma ei sotke siivoojien puhelimia. Muutokset menevät eteenpäin kerralla. |
| **Kaksi sovellusta, yksi koodi** | Toimisto käyttää tietokonetta. Siivooja saa yhden käden puhelinsovelluksen, jonka voi asentaa kotinäytölle. |
| **Sairastumisen syytä ei kysytä** | Tietosuoja: terveystieto ei kuulu vuorosuunnitteluun. Kysytään vain kesto. |
| **Kutsupohjainen kirjautuminen** | Tunnuksen voi luoda vain kutsuttu osoite. Tämä on varmistettu tietokannan tarkistuksella. |
| **Oikeat päivämäärät** | Yrityksen aikavyöhyke, kesäaika ja suomen- ja englanninkielinen käyttöliittymä. Saavutettavuus WCAG 2.1 AA, tarkistetaan automaattisesti. |
| **Ilmaiset palvelut** | Supabase (tietokanta, kirjautuminen, tiedostot) ja Cloudflare Pages. Käyttö maksaa 0 € kuukaudessa. |

**Teknologiat:**
- **Käyttöliittymä:** React 19, TypeScript, Vite, Tailwind CSS 4 ja TanStack Query.
- **Palvelin:** Supabase: PostgreSQL, Auth, Storage, Edge Functions ja pg_cron.
- **Testit:** Vitest, pgTAP ja Playwright.

Arkkitehtuuri kuvina ja selitettynä: [järjestelmäkuvaus](https://vuorokone.pages.dev/system-design/).

## Testaus

```bash
npm run typecheck       # TypeScript-tarkistus
npm run test:coverage   # 1 024 yksikkötestiä: sääntömoottori, sopivuuspisteet, päivämäärät, roolit, tekstit, kontrastit (kattavuusraja 90 %)
npm run test:db         # 256 tietokantatestiä (pgTAP): yritysten erottelu, roolit, sääntöportti, kuvat
npm run test:e2e        # 23 selaintestiä Chromiumissa ja Firefoxissa, saavutettavuustarkistukset mukana
```

GitHub Actions ajaa kaikki testit jokaisesta muutoksesta. Selaintestit käyttävät oikeaa tietokantaa: niissä kirjaudutaan sisään, suunnitellaan ja julkaistaan viikko, ilmoitetaan sairastumisesta ja hyväksytään tarjous.

## Keskeneräistä ja rajoitukset

- **Push-ilmoitukset puuttuvat.** Siivooja näkee muutokset, kun avaa sovelluksen. Näkymät päivittyvät myös itsestään minuutin välein.
- **Esihenkilön hyväksyntäjono puuttuu.** Joustavan säännön ohitus kirjataan lokiin, mutta sitä ei vielä hyväksytetä.
- **Eskalaatio on tekemättä.** Ulkopuolista sijaista ja käynnin perumista asiakkaalle ilmoittaen ei vielä ole.
- **Päivänäkymä ei toimi ilman verkkoa.**
- **Muuta puuttuvaa:**
  - tietosuojatyökalut (seloste, tietojen vienti ja poisto);
  - ruotsin kieli;
  - asiakastietojen tuonti.
- **Demoympäristön rajoitukset:**
  - Sähköpostia ei lähetetä, joten kirjautumislinkki ei toimi.
  - Google- ja X-kirjautuminen ovat pois päältä.
  - Kaikilla tunnuksilla on yhteinen salasana.
  - Demon tiedot eivät palaudu itsestään.

Koko suunnitelma vaiheittain: [PLAN.md](PLAN.md).

## Käynnistys omalla koneella

Tarvitset:
- [Node.js](https://nodejs.org) 22.12 tai uudemman;
- [Docker Desktopin](https://www.docker.com/products/docker-desktop/) käynnissä.

```bash
git clone https://github.com/DarikCode/kotova-vuoro.git
cd kotova-vuoro
npm install
npm run db:start                          # paikallinen Supabase Dockerissa, ensimmäisellä kerralla lataa kuvat
cp .env.example .env.development.local
```

Avaa `.env.development.local` ja liitä siihen publishable key, jonka `db:start` tulosti. Saman avaimen tulostaa myös `npx supabase@3.4.0 status`. Sitten:

```bash
npm run dev                               # http://localhost:5174
```

Kirjaudu samoilla tunnuksilla kuin demossa. Paikallisesti myös kirjautumislinkki toimii: linkki tulee testipostilaatikkoon osoitteessa http://127.0.0.1:55324.

Muut komennot:
- `npm run db:reset` palauttaa esimerkkidatan.
- `npm run db:stop` pysäyttää tietokannan.

## Hakemistorakenne

```
supabase/migrations/   tietokanta: taulut, rivitason tietoturva, sääntöportti, yöajot
supabase/functions/    kirjautumisfunktio (puhelin, QR, Face ID)
supabase/seed.sql      kuvitteellinen yritys: 20 siivoojaa, asiakkaat ja suunniteltu viikko
src/app/               näkymät, toimiston ja puhelimen asettelut, istunto ja datahaut
src/engine/            sääntömoottori: lepoajat, rajat, taidot, matkat, järjestys
src/lib/               pienet testatut apufunktiot: sopivuuspisteet, roolit, aikavyöhykkeet
tests/                 yksikkö- ja selaintestit (tietokantatestit: supabase/tests/)
docs/                  projektisivu: esittely ja järjestelmäkuvaus
```

Julkaisu ja ylläpito: [HOSTING.md](HOSTING.md).

## Lisenssi

[MIT](LICENSE). Demon henkilöt ovat keksittyjä. Profiilikuvat ovat Unsplashin kuvia sen lisenssillä: [supabase/seed-avatars.CREDITS.md](supabase/seed-avatars.CREDITS.md).
