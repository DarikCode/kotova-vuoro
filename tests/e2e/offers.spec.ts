import { expect, test, type Browser, type Page } from "@playwright/test";
import { expectAccessible, signIn } from "./helpers";

// Seeded by supabase/seed.sql: the owner and six cleaners.
const OWNER = "owner@vuorokone.example";
const SEEDED: Record<string, string> = {
  "Hanna Koskinen": "hanna@vuorokone.example",
  "Jussi Korhonen": "jussi@vuorokone.example",
  "Leena Mäkinen": "leena@vuorokone.example",
  "Mirja Virtanen": "mirja@vuorokone.example",
  "Sanna Heikkinen": "sanna@vuorokone.example",
  "Timo Laine": "timo@vuorokone.example",
};

async function phoneFor(browser: Browser, name: string): Promise<Page> {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await signIn(page, SEEDED[name]!);
  return page;
}

test("a visit is offered to two cleaners; one says no, the other takes it, starts and finishes it", async ({ page, browser }) => {
  await signIn(page, OWNER);
  const name = `Tarjousperhe ${Date.now()}`;
  // Later today (offers are only for visits that have not ended), on a 15-minute slot.
  const [h, m] = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Helsinki", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .format(new Date())
    .split(":")
    .map(Number) as [number, number];
  test.skip(h >= 23, "too close to midnight for a visit later today");
  const slot = Math.ceil((h * 60 + m + 30) / 15) * 15 + 15 * Math.floor(Math.random() * 3);
  const clock = `${String(Math.floor(slot / 60)).padStart(2, "0")}:${String(slot % 60).padStart(2, "0")}`;

  await page.goto("/customers");
  await page.getByRole("button", { name: "Lisää asiakas" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Nimi", { exact: true }).fill(name);
  await sheet.getByLabel("Katuosoite").fill("Tarjouskuja 4");
  await sheet.getByRole("button", { name: "Lisää asiakas" }).click();
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
  await page.getByRole("button", { name: "Lisää toistuva käynti" }).click();
  for (const day of ["ma", "ti", "ke", "to", "pe", "la", "su"]) await sheet.getByText(day, { exact: true }).click();
  await sheet.getByLabel("Alkaa klo").fill(clock);
  await sheet.getByLabel("Kesto").selectOption({ label: "15 min" });
  await sheet.getByRole("button", { name: "Tallenna" }).click();
  await expect(page.getByText(/Tallennettu\. Tulevia käyntejä/)).toBeVisible();
  await page.goto("/week");
  await page.getByRole("button", { name: "Luo käynnit" }).click();
  await expect(page.getByText(/uutta käyntiä|ajan tasalla/)).toBeVisible();

  // Today: open today's visit and offer it to two seeded cleaners.
  await page.goto("/today");
  const row = page.getByRole("region", { name: "Ilman tekijää" }).getByRole("listitem").filter({ hasText: name }).filter({ hasText: "Tänään" });
  await row.getByRole("button", { name: `Etsi tekijä: ${name}` }).click();
  const offer = sheet.getByRole("region", { name: "Tarjoa" });
  await expect(offer.getByText("Ensimmäinen hyväksyjä saa käynnin.", { exact: false })).toBeVisible();
  // Untick the preselected people and tick two seeded cleaners. Chips are
  // read and clicked one at a time by position (locator.evaluateAll crashes
  // Playwright's Firefox here, and earlier test runs leave look-alike names).
  const boxes = offer.getByRole("checkbox");
  await expect(boxes.first()).toBeAttached();
  const pill = (i: number) => boxes.nth(i).locator("xpath=ancestor::label[1]");
  const chosen: string[] = [];
  for (let i = 0; i < (await boxes.count()); i++) {
    if (await boxes.nth(i).isChecked()) await pill(i).click();
  }
  for (let i = 0; i < (await boxes.count()) && chosen.length < 2; i++) {
    const label = (await pill(i).innerText()).trim();
    if (label in SEEDED) {
      await pill(i).click();
      chosen.push(label);
    }
  }
  expect(chosen).toHaveLength(2);
  await expectAccessible(page);
  await offer.getByRole("button", { name: "Lähetä tarjous (2)" }).click();
  await expect(page.getByText("Tarjous lähetetty 2 henkilölle.")).toBeVisible();
  await expect(offer.getByText(/^Odottaa · \d+ min$/)).toHaveCount(2);
  await page.keyboard.press("Escape");
  await expect(row.getByText(/Tarjottu 2 henkilölle/)).toBeVisible();

  const [taker, decliner] = chosen as [string, string];

  // The first one cannot make it.
  const no = await phoneFor(browser, decliner);
  const noCard = no.getByRole("article").filter({ hasText: name });
  await expect(noCard.getByText(/^Vastaa \d+ min kuluessa$/)).toBeVisible();
  await expectAccessible(no);
  await noCard.getByRole("button", { name: "En voi" }).click();
  await expect(no.getByText("Kiitos vastauksesta.")).toBeVisible();
  await expect(noCard).toHaveCount(0);
  await no.context().close();

  // The other takes it, starts it and finishes it.
  const yes = await phoneFor(browser, taker);
  await yes.getByRole("article").filter({ hasText: name }).getByRole("button", { name: "Otan käynnin" }).click();
  await expect(yes.getByText("Käynti on nyt sinun.")).toBeVisible();
  const visit = yes.getByRole("article").filter({ hasText: name }).filter({ has: yes.getByRole("button", { name: "Aloita käynti" }) });
  await visit.getByRole("button", { name: "Aloita käynti" }).click();
  // Scoped to this visit: earlier runs the same day leave other finished visits.
  const mine = yes.getByRole("article").filter({ hasText: name });
  await expect(mine.getByText(/^Aloitettu klo \d{2}:\d{2}$/)).toBeVisible();
  await mine.getByRole("button", { name: "Merkitse valmiiksi" }).click();
  await expect(mine.getByText(/^Valmis klo \d{2}:\d{2}$/)).toBeVisible();
  await expectAccessible(yes);
  await yes.context().close();

  // The office sees who answered how, and the visit done.
  await page.reload();
  await expect(row).toHaveCount(0);
  const working = page.getByRole("region", { name: "Töissä tänään" });
  // The visit chip inside the cleaner's row (the row itself is a list item too).
  await expect(working.getByRole("listitem").filter({ hasText: name }).filter({ hasText: "Valmis" }).last()).toBeVisible();
});
