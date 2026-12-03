import { expect, test, type Page } from "@playwright/test";
import { expectAccessible, freshEmail, lastMessageId, signIn, signInLink } from "./helpers";

// Seeded by supabase/seed.sql. The other tests sign in with email links, so a
// password set here does not change how they run.
const OWNER = "owner@vuorokone.example";

async function signOut(page: Page) {
  await page.goto("/profile");
  await page.getByRole("button", { name: "Kirjaudu ulos" }).click();
  await expect(page).toHaveURL(/\/login/);
}

async function passwordSignIn(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Sähköpostiosoite").fill(email);
  await page.getByLabel("Salasana", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Kirjaudu sisään" }).click();
}

test("set a password in the profile, then sign in with it", async ({ page }) => {
  const password = `testi-${Date.now()}`;
  await signIn(page, OWNER);

  await page.goto("/profile");
  const form = page.getByRole("region", { name: "Salasana" });
  await form.getByLabel("Uusi salasana", { exact: true }).fill("lyhyt");
  await form.getByLabel("Uusi salasana uudelleen").fill("lyhyt");
  await form.getByRole("button", { name: "Tallenna salasana" }).click();
  await expect(form.getByText("Salasanassa pitää olla vähintään 8 merkkiä.")).toBeVisible();

  await form.getByLabel("Uusi salasana", { exact: true }).fill(password);
  await form.getByLabel("Uusi salasana uudelleen").fill(`${password}x`);
  await form.getByRole("button", { name: "Tallenna salasana" }).click();
  await expect(form.getByText("Salasanat eivät täsmää.")).toBeVisible();

  await form.getByLabel("Uusi salasana uudelleen").fill(password);
  await form.getByRole("button", { name: "Tallenna salasana" }).click();
  await expect(page.getByText("Salasana tallennettu.")).toBeVisible();
  await expectAccessible(page);

  await signOut(page);
  await expectAccessible(page);
  await passwordSignIn(page, OWNER, "väärä-salasana");
  await expect(page.getByText("Sähköposti tai salasana on väärin.")).toBeVisible();

  await passwordSignIn(page, OWNER, password);
  await expect(page).toHaveURL(/\/today$/);
});

test("a forgotten password is reset with an emailed link", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Unohtuiko salasana?" }).click();
  await expect(page.getByText("Kirjoita ensin sähköpostiosoitteesi")).toBeVisible();

  await page.getByLabel("Sähköpostiosoite").fill(OWNER);
  const before = await lastMessageId(OWNER);
  await page.getByRole("button", { name: "Unohtuiko salasana?" }).click();
  await expect(page.getByRole("heading", { name: "Katso sähköpostisi" })).toBeVisible();
  await expect(page.getByText("linkin uuden salasanan asettamiseen")).toBeVisible();

  await page.goto(await signInLink(OWNER, before));
  await expect(page).toHaveURL(/\/set-password$/);
  await expect(page.getByRole("heading", { name: "Aseta uusi salasana" })).toBeVisible();
  await expectAccessible(page);

  const password = `uusi-${Date.now()}`;
  await page.getByLabel("Uusi salasana", { exact: true }).fill(password);
  await page.getByLabel("Uusi salasana uudelleen").fill(password);
  await page.getByRole("button", { name: "Tallenna salasana" }).click();
  await expect(page).toHaveURL(/\/today$/);

  await signOut(page);
  await passwordSignIn(page, OWNER, password);
  await expect(page).toHaveURL(/\/today$/);
});

test("an address without an account learns nothing from a reset request", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Sähköpostiosoite").fill(freshEmail("nobody"));
  await page.getByRole("button", { name: "Unohtuiko salasana?" }).click();
  await expect(page.getByRole("heading", { name: "Katso sähköpostisi" })).toBeVisible();
});
