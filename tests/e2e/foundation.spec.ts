import { expect, test } from "@playwright/test";
import { expectAccessible, freshEmail, lastMessageId, signIn, signInLink, useEmailLink } from "./helpers";

// Seeded by supabase/seed.sql: the owner of the local "Kotova Oy" company.
const OWNER = "owner@vuorokone.example";

test("an uninvited address is told to ask the office for an invitation", async ({ page }) => {
  await page.goto("/login");
  await expectAccessible(page);
  await useEmailLink(page);
  await page.getByLabel("Sähköpostiosoite").fill(freshEmail("stranger"));
  await page.getByRole("button", { name: "Lähetä kirjautumislinkki" }).click();
  await expect(page.getByText("Tätä osoitetta ei ole kutsuttu Vuorokoneeseen")).toBeVisible();
});

test("the owner invites a cleaner, who signs in straight into the phone app", async ({ page, browser }) => {
  await signIn(page, OWNER);
  await expect(page).toHaveURL(/\/today$/);
  await expect(page.getByRole("heading", { name: "Tänään", level: 1 })).toBeVisible();
  await expectAccessible(page);

  await page.getByRole("link", { name: "Henkilöt" }).click();
  await expect(page.getByRole("heading", { name: "Henkilöt" })).toBeVisible();
  await expectAccessible(page);

  const cleaner = freshEmail("cleaner");
  await page.getByRole("button", { name: "Kutsu henkilö" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Nimi").fill("Testi Siivooja");
  await dialog.getByLabel("Sähköpostiosoite").fill(cleaner);
  await expectAccessible(page);
  await dialog.getByRole("button", { name: "Luo kutsu" }).click();
  await expect(dialog.getByRole("heading", { name: "Kutsu valmis" })).toBeVisible();
  await dialog.getByRole("button", { name: "Valmis" }).click();
  await expect(page.getByText(cleaner)).toBeVisible();

  // The same address can't be invited twice.
  await page.getByRole("button", { name: "Kutsu henkilö" }).click();
  await dialog.getByLabel("Nimi").fill("Testi Siivooja");
  await dialog.getByLabel("Sähköpostiosoite").fill(cleaner);
  await dialog.getByRole("button", { name: "Luo kutsu" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Tähän osoitteeseen on jo voimassa oleva kutsu.");
  await dialog.getByRole("button", { name: "Peruuta" }).click();

  // The cleaner signs in on their own phone.
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "fi-FI", serviceWorkers: "block" });
  const p = await phone.newPage();
  await signIn(p, cleaner);
  await expect(p).toHaveURL(/\/my$/);
  await expect(p.getByText("Ei käyntejä")).toBeVisible();
  await expectAccessible(p);

  // Office pages are not for cleaners.
  await p.goto("/people");
  await expect(p).toHaveURL(/\/my$/);
  await phone.close();

  // Back in the office, the cleaner is now a member and the invitation is gone.
  await page.reload();
  await expect(page.getByRole("region", { name: "Jäsenet" }).getByText(cleaner)).toBeVisible();
  await expect(page.getByRole("button", { name: `Kopioi linkki: ${cleaner}` })).toHaveCount(0);
});

test("a used sign-in link does not work twice", async ({ page }) => {
  await page.goto("/login");
  await useEmailLink(page);
  await page.getByLabel("Sähköpostiosoite").fill(OWNER);
  const before = await lastMessageId(OWNER);
  await page.getByRole("button", { name: "Lähetä kirjautumislinkki" }).click();
  const link = await signInLink(OWNER, before);
  await page.goto(link);
  await expect(page).toHaveURL(/\/today$/);
  await page.context().clearCookies();
  await page.evaluate(() => window.localStorage.clear());
  await page.goto(link);
  await expect(page.getByText("Kirjautumislinkki on vanhentunut tai jo käytetty")).toBeVisible({ timeout: 10_000 });
});
