import { expect, test } from "@playwright/test";
import { expectAccessible, signIn } from "./helpers";

// Seeded by supabase/seed.sql: the owner, plus fictional areas, skills and customers.
const OWNER = "owner@vuorokone.example";

test("the owner adds a customer with a site, edits it and archives it", async ({ page }) => {
  await signIn(page, OWNER);
  await page.getByRole("navigation", { name: "Päävalikko" }).getByRole("link", { name: "Asiakkaat", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Asiakkaat", exact: true })).toBeVisible();
  await expectAccessible(page);

  const name = `Testiasiakas ${Date.now()}`;
  await page.getByRole("button", { name: "Lisää asiakas" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Nimi", { exact: true }).fill(name);
  await sheet.getByLabel("Puhelin").fill("+358 50 000 9999");
  await sheet.getByLabel("Katuosoite").fill("Kokeilukatu 1 A 2");
  await sheet.getByLabel("Alue").selectOption({ label: "Kallio" });
  await sheet.locator("label").filter({ hasText: /^Ikkunat$/ }).first().click();
  await expect(sheet.getByRole("checkbox", { name: "Ikkunat" }).first()).toBeChecked();
  await expectAccessible(page);
  await sheet.getByRole("button", { name: "Lisää asiakas" }).click();

  // Lands on the new customer's page.
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
  const card = page.getByRole("article").filter({ hasText: "Kokeilukatu 1 A 2" });
  await expect(card).toContainText("Kallio");
  await expect(card).toContainText("Ikkunat");
  await expect(card).toContainText("Mihin aikaan tahansa");
  await expectAccessible(page);

  // A wrong start window is refused with an explanation; a right one is saved.
  await card.getByRole("button", { name: "Muokkaa" }).click();
  await sheet.getByLabel("Aikaisintaan").fill("10:00");
  await sheet.getByLabel("Viimeistään").fill("08:00");
  await sheet.getByRole("button", { name: "Tallenna" }).click();
  await expect(sheet.getByText("Anna molemmat ajat muodossa 07:00, loppu alun jälkeen.")).toBeVisible();
  await sheet.getByLabel("Viimeistään").fill("11:30");
  await sheet.getByRole("button", { name: "Tallenna" }).click();
  await expect(card).toContainText("10:00–11:30");

  // Archive: gone from the active list, shown under "Arkistoidut".
  await page.getByRole("button", { name: "Arkistoi asiakas" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Arkistoi asiakas" }).click();
  await expect(page.getByText("Arkistoitu", { exact: true })).toBeVisible();
  await page.getByRole("main").getByRole("link", { name: "Asiakkaat", exact: true }).click();
  await page.getByRole("searchbox", { name: "Hae nimellä tai osoitteella" }).fill(name);
  await expect(page.getByText("Ei osumia.")).toBeVisible();
  await page.getByRole("radio", { name: "Arkistoidut" }).click();
  await expect(page.getByRole("link", { name: new RegExp(name) })).toBeVisible();
});

test("settings: areas, skills and the travel-time grid", async ({ page }) => {
  await signIn(page, OWNER);
  await page.goto("/settings?tab=areas");
  await expect(page.getByRole("heading", { name: "Alueet", exact: true })).toBeVisible();
  await expectAccessible(page);

  const area = `Testialue ${Date.now() % 100000}`;
  await page.getByRole("textbox", { name: "Lisää alue" }).fill(area);
  await page.getByRole("button", { name: "Lisää alue" }).click();
  await expect(page.getByText(area, { exact: true })).toBeVisible();

  await page.getByRole("radio", { name: "Matka-ajat" }).click();
  const cell = page.getByRole("textbox", { name: `Kallio – ${area}, minuuttia` }).or(page.getByRole("textbox", { name: `${area} – Kallio, minuuttia` }));
  await cell.fill("17");
  await cell.press("Enter");
  await expect(page.getByText("Matka-aika tallennettu")).toBeVisible();
  await expectAccessible(page);

  // Clean up: delete the area again (its travel times go with it).
  await page.getByRole("radio", { name: "Alueet ja taidot" }).click();
  await page.getByRole("button", { name: `Poista alue: ${area}` }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Poista alue" }).click();
  await expect(page.getByText(area, { exact: true })).toHaveCount(0);
});

test("a person's work details are saved and validated", async ({ page }) => {
  await signIn(page, OWNER);
  await page.goto("/people");
  await page.getByRole("main").getByRole("link", { name: /Paula Paavola/ }).click();
  await expect(page.getByRole("heading", { name: "Paula Paavola" })).toBeVisible();
  await expectAccessible(page);

  await page.getByLabel("Viikkotunnit enintään").fill("80");
  await page.getByRole("button", { name: "Tallenna" }).click();
  await expect(page.getByText("Viikkotunnit 1–60 h.")).toBeVisible();

  await page.getByLabel("Viikkotunnit enintään").fill("37,5");
  await page.getByLabel("Kotialue").selectOption({ label: "Töölö" });
  await page.getByRole("button", { name: "Tallenna" }).click();
  await expect(page.getByText("Työtiedot tallennettu")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Viikkotunnit enintään")).toHaveValue("37,5");
  await expect(page.getByLabel("Kotialue")).toHaveValue(/.+/);
});
