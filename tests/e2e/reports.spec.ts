import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { expectAccessible, signIn } from "./helpers";

// Seeded by supabase/seed.sql: the owner and six cleaners.
const OWNER = "owner@vuorokone.example";
const SEEDED = ["Hanna Koskinen", "Jussi Korhonen", "Leena Mäkinen", "Mirja Virtanen", "Sanna Heikkinen", "Timo Laine"];
const seededChoice = new RegExp(`^Valitse (${SEEDED.join("|")})$`);

/** A new customer with a phone number and a visit every day at `clock`. */
async function customerWithDailyVisit(page: Page, name: string, clock: string, duration: string) {
  await page.goto("/customers");
  await page.getByRole("button", { name: "Lisää asiakas" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Nimi", { exact: true }).fill(name);
  await sheet.getByLabel("Puhelin").fill("+358 40 765 4321");
  await sheet.getByLabel("Katuosoite").fill("Viestitie 4");
  await sheet.getByRole("button", { name: "Lisää asiakas" }).click();
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
  await page.getByRole("button", { name: "Lisää toistuva käynti" }).click();
  for (const day of ["ma", "ti", "ke", "to", "pe", "la", "su"]) await sheet.getByText(day, { exact: true }).click();
  await sheet.getByLabel("Alkaa klo").fill(clock);
  await sheet.getByLabel("Kesto").selectOption({ label: duration });
  await sheet.getByRole("button", { name: "Tallenna" }).click();
  await expect(page.getByText(/Tallennettu\. Tulevia käyntejä/)).toBeVisible();
}

/** Opens the visit on the board, gives it to the best-fitting seeded cleaner and returns their name. */
async function assignFirst(page: Page, visit: RegExp): Promise<string> {
  await page.getByRole("button", { name: visit }).first().click();
  const best = page.getByRole("dialog").getByRole("region", { name: "Sopivat" }).getByRole("button", { name: seededChoice }).first();
  const cleaner = ((await best.getAttribute("aria-label")) ?? "").replace("Valitse ", "");
  await best.click();
  await expect(page.getByText(`${cleaner} sai käynnin.`)).toBeVisible();
  await page.keyboard.press("Escape");
  return cleaner;
}

async function publish(page: Page) {
  await page.getByRole("button", { name: /^Julkaise \(\d+\)$/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Julkaise viikko" }).click();
  await expect(page.getByText(/^Viikko \d+ julkaistu\./)).toBeVisible();
}

test("a published change drafts a message to the customer, sent from the outbox", async ({ page }) => {
  await signIn(page, OWNER);
  const name = `Viestiperhe ${Date.now()}`;
  await customerWithDailyVisit(page, name, "04:30", "1 h");

  // Next week's Monday visit gets a cleaner and is published: the normal schedule, no message.
  await page.goto("/week");
  await page.getByRole("button", { name: "Luo käynnit", exact: true }).click();
  await expect(page.getByText(/uutta käyntiä|ajan tasalla/)).toBeVisible();
  await page.getByRole("button", { name: "Seuraava viikko" }).click();
  const nextWeek = page.url();
  await assignFirst(page, new RegExp(`^04:30.*${name}`));
  await publish(page);
  await page.goto("/outbox");
  await expect(page.getByRole("heading", { name: "Lähtevät", level: 1 })).toBeVisible();
  await expect(page.getByRole("article", { name })).toHaveCount(0);

  // The agreement moves to 06:15; once published, the customer has to be told.
  await page.goto("/customers");
  await page.getByRole("link", { name: new RegExp(name) }).click();
  await page.getByRole("button", { name: /^Muokkaa: Joka viikko/ }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Alkaa klo").fill("06:15");
  await sheet.getByRole("button", { name: "Tallenna" }).click();
  await expect(page.getByText(/Tallennettu\. Tulevia käyntejä/)).toBeVisible();
  await page.goto(nextWeek);
  await publish(page);

  await page.getByRole("navigation", { name: "Päävalikko" }).getByRole("link", { name: "Lähtevät" }).click();
  const card = page.getByRole("article", { name });
  await expect(card).toBeVisible();
  await expect(card.getByText("Aika muuttui")).toBeVisible();
  await expect(card.getByText("Tekstiviesti · +358 40 765 4321")).toBeVisible();
  const text = card.getByLabel("Viesti asiakkaalle");
  await expect(text).toHaveValue(/^Hei! Siivouskäyntinne osoitteessa Viestitie 4 on siirretty\. Uusi aika: .* klo 6\.15–7\.15 \(aiemmin .* klo 4\.30–5\.30\)/);
  await expect(card.getByRole("link", { name: "Avaa viestisovelluksessa" })).toHaveAttribute("href", /^sms:\+358407654321\?body=Hei!/);
  await expectAccessible(page);

  // The office edits the text, sends it from its own phone and marks it sent.
  await text.fill("Hei! Maanantain siivous siirtyy klo 6.15. Terveisin Kotova");
  await card.getByRole("button", { name: "Merkitse lähetetyksi" }).click();
  await expect(page.getByText("Merkitty lähetetyksi.")).toBeVisible();
  await expect(page.getByRole("article", { name })).toHaveCount(0);

  await page.getByRole("radio", { name: "Käsitellyt" }).click();
  const sent = page.getByRole("article", { name });
  await expect(sent.getByText(/^Lähetetty /)).toBeVisible();
  await expect(sent.getByLabel("Viesti asiakkaalle")).toHaveValue("Hei! Maanantain siivous siirtyy klo 6.15. Terveisin Kotova");
  await expectAccessible(page);
});

test("hours come from check-ins; a missing time is corrected and the hours download as CSV", async ({ page }) => {
  // Today's visit at 00:00–00:15 is over (unless the test runs just after midnight).
  test.skip(new Date().getHours() === 0 && new Date().getMinutes() < 20, "the visit must be over");
  await signIn(page, OWNER);
  const name = `Tuntiperhe ${Date.now()}`;
  await customerWithDailyVisit(page, name, "00:00", "15 min");
  await page.goto("/week");
  await page.getByRole("button", { name: "Luo käynnit", exact: true }).click();
  await expect(page.getByText(/uutta käyntiä|ajan tasalla/)).toBeVisible();
  const cleaner = await assignFirst(page, new RegExp(`^00:00.*${name}`));

  await page.getByRole("navigation", { name: "Päävalikko" }).getByRole("link", { name: "Tunnit ja raportit" }).click();
  await expect(page.getByRole("heading", { name: "Tunnit ja raportit", level: 1 })).toBeVisible();
  await page.getByRole("button", { name: "Tämä viikko" }).click();
  await expect(page.getByRole("button", { name: "Tämä viikko" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("table", { name: "Tunnit siivoojittain" })).toBeVisible();
  await expectAccessible(page);

  // The chart: days are read with the arrow keys.
  const chart = page.getByRole("slider", { name: "Tehdyt tunnit päivä päivältä" });
  await chart.focus();
  await chart.press("Home");
  await expect(chart).toHaveAttribute("aria-valuetext", /^ma \d{1,2}\.\d{1,2}\.: tehty .+, suunniteltu .+$/);
  await chart.press("ArrowRight");
  await expect(chart).toHaveAttribute("aria-valuetext", /^ti \d{1,2}\.\d{1,2}\.: /);
  await chart.press("Escape");

  await page.getByRole("button", { name: `Näytä käynnit: ${cleaner}` }).click();
  const visits = page.getByRole("table", { name: `Käynnit: ${cleaner}` });
  const row = visits.getByRole("row").filter({ hasText: name }).first();
  await expect(row.getByText("Aloitus puuttuu")).toBeVisible();
  await expectAccessible(page);

  // The supervisor's fix: times typed by hand, with a reason.
  await row.getByRole("button", { name: new RegExp(`^Korjaa ajat: ${name}`) }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Aloitti klo").fill("0.05");
  await sheet.getByLabel("Lopetti klo").fill("0.20");
  await sheet.getByRole("button", { name: "Tallenna ajat" }).click();
  await expect(sheet.getByText("Kirjoita syy (vähintään 5 merkkiä).")).toBeVisible();
  await sheet.getByLabel("Syy").fill("Unohti kirjata, varmistettu puhelimessa");
  await sheet.getByRole("button", { name: "Tallenna ajat" }).click();
  await expect(page.getByText("Ajat korjattu.")).toBeVisible();
  await expect(row.getByText("Tehty", { exact: true })).toBeVisible();
  await expect(row.getByText("Korjattu")).toBeVisible();
  await expect(row.getByRole("cell", { name: "15 min" })).toBeVisible();

  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Lataa käynnit (CSV)" }).click()]);
  expect(download.suggestedFilename()).toMatch(/^kaynnit-\d{4}-\d{2}-\d{2}-\d{4}-\d{2}-\d{2}\.csv$/);
  const csv = await readFile((await download.path())!, "utf8");
  expect(csv.startsWith("﻿Päivä;Siivooja;Asiakas;")).toBe(true);
  expect(csv).toContain(`;${cleaner};${name};Viestitie 4;00:00;00:15;0,25;00:05;00:20;0,25;Tehty;Unohti kirjata, varmistettu puhelimessa`);
});
