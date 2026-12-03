import { expect, test } from "@playwright/test";
import { expectAccessible, signIn } from "./helpers";

// Seeded by supabase/seed.sql: the owner and six cleaners (first name @vuorokone.example).
const OWNER = "owner@vuorokone.example";
const SEEDED: Record<string, string> = {
  "Hanna Koskinen": "hanna@vuorokone.example",
  "Jussi Korhonen": "jussi@vuorokone.example",
  "Leena Mäkinen": "leena@vuorokone.example",
  "Mirja Virtanen": "mirja@vuorokone.example",
  "Sanna Heikkinen": "sanna@vuorokone.example",
  "Timo Laine": "timo@vuorokone.example",
};

test("a planner gives a visit to the best fit, publishes it and the cleaner sees it on the phone", async ({ page, browser }) => {
  await signIn(page, OWNER);
  const name = `Taulukko ${Date.now()}`;

  // A customer with a visit every day at 05:00 (before the seeded visits).
  await page.goto("/customers");
  await page.getByRole("button", { name: "Lisää asiakas" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Nimi", { exact: true }).fill(name);
  await sheet.getByLabel("Katuosoite").fill("Taulutie 3");
  await sheet.getByRole("button", { name: "Lisää asiakas" }).click();
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
  await page.getByRole("button", { name: "Lisää toistuva käynti" }).click();
  for (const day of ["ma", "ti", "ke", "to", "pe", "la", "su"]) await sheet.getByText(day, { exact: true }).click();
  await sheet.getByLabel("Alkaa klo").fill("05:00");
  await sheet.getByLabel("Kesto").selectOption({ label: "1 h" });
  await sheet.getByRole("button", { name: "Tallenna" }).click();
  await expect(page.getByText(/Tallennettu\. Tulevia käyntejä/)).toBeVisible();

  // The board: create today's visit too, then open the first one (today).
  await page.goto("/week");
  await page.getByRole("button", { name: "Luo käynnit", exact: true }).click();
  await expect(page.getByText(/uutta käyntiä|ajan tasalla/)).toBeVisible();
  await expect(page.getByRole("table", { name: /^Viikko \d+$/ })).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("button", { name: new RegExp(`^05:00.*${name}`) }).first().click();
  await expect(sheet.getByRole("heading", { name })).toBeVisible();
  await expect(sheet.getByText("Ei tekijää")).toBeVisible();
  await expectAccessible(page);

  // Take the best fit among the seeded cleaners (other tests invite more).
  const best = sheet
    .getByRole("region", { name: "Sopivat" })
    .getByRole("button", { name: new RegExp(`^Valitse (${Object.keys(SEEDED).join("|")})$`) })
    .first();
  const cleaner = ((await best.getAttribute("aria-label")) ?? "").replace("Valitse ", "");
  expect(Object.keys(SEEDED)).toContain(cleaner);
  await best.click();
  await expect(page.getByText(`${cleaner} sai käynnin.`)).toBeVisible();

  // Publish.
  await page.getByRole("button", { name: /^Julkaise \(\d+\)$/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Julkaise viikko" }).click();
  await expect(page.getByText(/^Viikko \d+ julkaistu\./)).toBeVisible();
  await expect(page.getByRole("button", { name: "Julkaistu" })).toBeDisabled();

  // The cleaner sees it on their phone.
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const cleanerPage = await phone.newPage();
  await signIn(cleanerPage, SEEDED[cleaner]!);
  await expect(cleanerPage.getByRole("heading", { name: "Tänään", level: 1 })).toBeVisible();
  const card = cleanerPage.getByRole("article").filter({ hasText: name });
  await expect(card).toBeVisible();
  await expect(card.getByText("05:00–06:00")).toBeVisible();
  await expect(card.getByText("Taulutie 3")).toBeVisible();
  await expectAccessible(cleanerPage);

  // Taking the visit away reaches the phone only once it is published.
  const row = page.getByRole("row").filter({ has: page.getByRole("rowheader", { name: new RegExp(cleaner) }) });
  await row.getByRole("button", { name: new RegExp(`^05:00.*${name}`) }).click();
  await sheet.getByRole("button", { name: "Poista tekijä" }).click();
  await expect(page.getByText("Tekijä poistettu.")).toBeVisible();
  await page.keyboard.press("Escape");
  await cleanerPage.reload();
  await expect(cleanerPage.getByRole("article").filter({ hasText: name })).toBeVisible();
  await page.getByRole("button", { name: /^Julkaise \(\d+\)$/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Julkaise viikko" }).click();
  await expect(page.getByRole("button", { name: "Julkaistu" })).toBeDisabled();
  await cleanerPage.reload();
  await expect(cleanerPage.getByRole("heading", { name: "Tänään", level: 1 })).toBeVisible();
  await expect(cleanerPage.getByText(name)).toHaveCount(0);
  await phone.close();
});
