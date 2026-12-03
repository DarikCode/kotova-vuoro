import { expect, test } from "@playwright/test";
import { expectAccessible, signIn } from "./helpers";

// Seeded by supabase/seed.sql: the owner, customers and their agreements.
const OWNER = "owner@vuorokone.example";

test("a recurring visit is planned, shows on the week plan and can be ended", async ({ page }) => {
  await signIn(page, OWNER);
  const name = `Toistoperhe ${Date.now()}`;

  await page.goto("/customers");
  await page.getByRole("button", { name: "Lisää asiakas" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Nimi", { exact: true }).fill(name);
  await sheet.getByLabel("Katuosoite").fill("Toistokatu 5");
  await sheet.getByRole("button", { name: "Lisää asiakas" }).click();
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();

  const card = page.getByRole("article").filter({ hasText: "Toistokatu 5" });
  await expect(card.getByText("Ei toistuvia käyntejä.", { exact: false })).toBeVisible();
  await card.getByRole("button", { name: "Lisää toistuva käynti" }).click();
  await expect(sheet.getByRole("heading", { name: "Uusi toistuva käynti" })).toBeVisible();

  // No weekday chosen yet: the form says what is missing.
  await sheet.getByRole("button", { name: "Tallenna" }).click();
  await expect(sheet.getByText("Valitse vähintään yksi viikonpäivä.")).toBeVisible();

  for (const day of ["ma", "ti", "ke", "to", "pe", "la", "su"]) {
    await sheet.getByText(day, { exact: true }).click();
  }
  await sheet.getByLabel("Alkaa klo").fill("7.15");
  await expect(sheet.getByRole("region", { name: "Seuraavat käynnit" }).getByRole("listitem")).toHaveCount(6);
  await expectAccessible(page);
  await sheet.getByRole("button", { name: "Tallenna" }).click();
  await expect(page.getByText(/Tallennettu\. Tulevia käyntejä \d+/)).toBeVisible();
  await expect(card.getByText("Joka viikko · ma, ti, ke, to, pe, la, su")).toBeVisible();
  await expect(card.getByText("klo 07:15", { exact: false })).toBeVisible();

  // The week plan lists the new visits; "Luo käynnit" also fills today.
  await page.getByRole("navigation", { name: "Päävalikko" }).getByRole("link", { name: "Viikkosuunnitelma" }).click();
  await expect(page.getByRole("heading", { name: /^Viikko \d+$/, level: 1 })).toBeVisible();
  await page.getByRole("radio", { name: "Lista" }).click();
  await page.getByRole("button", { name: "Luo käynnit", exact: true }).click();
  await expect(page.getByText(/uutta käyntiä|ajan tasalla/)).toBeVisible();
  await expect(page.getByRole("link", { name: new RegExp(name) }).first()).toBeVisible();
  await expectAccessible(page);

  await page.getByRole("button", { name: "Seuraava viikko" }).click();
  await expect(page).toHaveURL(/[?&]w=\d{4}-\d{2}-\d{2}/);
  await expect(page.getByRole("link", { name: new RegExp(name) })).toHaveCount(7);
  await page.getByRole("button", { name: "Tämä viikko" }).click();
  await expect(page).toHaveURL(/\/week\?view=list$/);

  // Planning further ahead: eight weeks from now, "Luo käynnit" fills every
  // week up to the one on screen.
  for (let i = 0; i < 8; i++) await page.getByRole("button", { name: "Seuraava viikko" }).click();
  await page.getByRole("button", { name: "Luo käynnit", exact: true }).click();
  await expect(page.getByText(/uutta käyntiä viikkoon \d+ asti|ajan tasalla/)).toBeVisible();
  await expect(page.getByRole("link", { name: new RegExp(name) })).toHaveCount(7);
  // Twelve weeks is the limit.
  for (let i = 0; i < 5; i++) await page.getByRole("button", { name: "Seuraava viikko" }).click();
  await expect(page.getByRole("button", { name: "Luo käynnit", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "Tämä viikko" }).click();

  // Ending the agreement removes its upcoming visits.
  await page.getByRole("link", { name: new RegExp(name) }).first().click();
  await card.getByRole("button", { name: /^Muokkaa: Joka viikko/ }).click();
  await sheet.getByRole("button", { name: "Lopeta sopimus" }).click();
  await expect(page.getByText("Sopimus lopetettu.", { exact: false })).toBeVisible();
  await expect(card.getByText("Ei toistuvia käyntejä.", { exact: false })).toBeVisible();
  await page.goto("/week?view=list");
  await page.getByRole("button", { name: "Seuraava viikko" }).click();
  // Wait for the week to load (a seeded weekly customer) before checking what is gone.
  await expect(page.getByRole("link", { name: /Perhe Nurmi/ }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: new RegExp(name) })).toHaveCount(0);
});
