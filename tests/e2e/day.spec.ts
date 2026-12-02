import { expect, test, type Page } from "@playwright/test";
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
const seededChoice = new RegExp(`^Valitse (${Object.keys(SEEDED).join("|")})$`);

/** Chooses the best-ranked seeded cleaner in the open assign sheet and returns their name. */
async function chooseSeeded(page: Page): Promise<string> {
  const best = page.getByRole("dialog").getByRole("region", { name: "Sopivat" }).getByRole("button", { name: seededChoice }).first();
  const name = ((await best.getAttribute("aria-label")) ?? "").replace("Valitse ", "");
  await best.click();
  await expect(page.getByText(`${name} sai käynnin.`)).toBeVisible();
  return name;
}

test("a cleaner reports sick and the office covers the visit the same day", async ({ page, browser }) => {
  await signIn(page, OWNER);
  const name = `Päiväperhe ${Date.now()}`;
  // A short visit early in the morning, on a slot unlikely to clash with earlier runs.
  const slot = 3 * 60 + 15 * Math.floor(Math.random() * 16);
  const clock = `${String(Math.floor(slot / 60)).padStart(2, "0")}:${String(slot % 60).padStart(2, "0")}`;

  await page.goto("/customers");
  await page.getByRole("button", { name: "Lisää asiakas" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Nimi", { exact: true }).fill(name);
  await sheet.getByLabel("Katuosoite").fill("Päivätie 7");
  await sheet.getByRole("button", { name: "Lisää asiakas" }).click();
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
  await page.getByRole("button", { name: "Lisää toistuva käynti" }).click();
  for (const day of ["ma", "ti", "ke", "to", "pe", "la", "su"]) await sheet.getByText(day, { exact: true }).click();
  await sheet.getByLabel("Alkaa klo").fill(clock);
  await sheet.getByLabel("Kesto").selectOption({ label: "15 min" });
  await sheet.getByRole("button", { name: "Tallenna" }).click();
  await expect(page.getByText(/Tallennettu\. Tulevia käyntejä/)).toBeVisible();

  // Today's visit goes to a seeded cleaner and is published.
  await page.goto("/week");
  await page.getByRole("button", { name: "Luo käynnit" }).click();
  await expect(page.getByText(/uutta käyntiä|ajan tasalla/)).toBeVisible();
  await page.getByRole("button", { name: new RegExp(`^${clock}.*${name}`) }).first().click();
  const first = await chooseSeeded(page);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /^Julkaise \(\d+\)$/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Julkaise viikko" }).click();
  await expect(page.getByRole("button", { name: "Julkaistu" })).toBeDisabled();

  // The cleaner reports sick for today on their phone.
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const cleanerPage = await phone.newPage();
  await signIn(cleanerPage, SEEDED[first]!);
  await expect(cleanerPage.getByRole("article").filter({ hasText: name })).toBeVisible();
  await cleanerPage.getByRole("button", { name: "Ilmoita sairaaksi" }).click();
  const sick = cleanerPage.getByRole("dialog");
  await expect(sick.getByText("Syytä ei kysytä.", { exact: false })).toBeVisible();
  await expectAccessible(cleanerPage);
  await sick.getByRole("button", { name: "Ilmoita", exact: true }).click();
  await expect(cleanerPage.getByText("Ilmoitettu. Toimisto näkee sen heti.")).toBeVisible();
  await expect(cleanerPage.getByRole("status").filter({ hasText: /Olet poissa .* asti\./ })).toBeVisible();
  await expect(cleanerPage.getByRole("article").filter({ hasText: name })).toHaveCount(0);
  await expect(cleanerPage.getByRole("button", { name: "Ilmoita sairaaksi" })).toHaveCount(0);
  // Their week view works too.
  await cleanerPage.getByRole("link", { name: "Viikko" }).click();
  await expect(cleanerPage.getByRole("heading", { name: /^Viikko \d+$/, level: 1 })).toBeVisible();
  await expectAccessible(cleanerPage);

  // The office sees it on Today and covers it with someone else.
  await page.goto("/today");
  const away = page.getByRole("region", { name: "Poissa" });
  await expect(away.getByText(first)).toBeVisible();
  const coverage = page.getByRole("region", { name: "Ilman tekijää" });
  // Today's visit (tomorrow's is in the list too, still without a cleaner).
  const freed = coverage.getByRole("listitem").filter({ hasText: name }).filter({ hasText: `Oli: ${first}` });
  await expect(freed).toBeVisible();
  await expectAccessible(page);
  await freed.getByRole("button", { name: `Etsi tekijä: ${name}` }).click();
  await page.getByRole("dialog").getByText(/Eivät voi ottaa/).click();
  await expect(page.getByRole("dialog").getByRole("listitem").filter({ hasText: first }).getByText("Poissa tänä päivänä")).toBeVisible();
  const second = await chooseSeeded(page);
  expect(second).not.toBe(first);
  await expect(freed).toHaveCount(0);

  // The new cleaner has it on their phone straight away (same-day change, no week publish needed).
  await phone.close();
  const phone2 = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const secondPage = await phone2.newPage();
  await signIn(secondPage, SEEDED[second]!);
  await expect(secondPage.getByRole("article").filter({ hasText: name })).toBeVisible();
  await phone2.close();

  // Back at work: the absence ends yesterday.
  await page.getByRole("button", { name: `Palasi töihin: ${first}` }).click();
  await expect(page.getByText(`${first} on taas töissä.`, { exact: false })).toBeVisible();
  await expect(away.getByText(first)).toHaveCount(0);
});
