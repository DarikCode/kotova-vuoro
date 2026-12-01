/** "Tarjoa 3 parhaalle": offers go to the cleaners' phones; first to accept gets the visit. */
import { expect, test, type Page } from "@playwright/test";
import { closePanel, expectUncovered, openAs, psql, reportSickOnBoard, resetDemo, signIn, uncoveredLane } from "./fixtures";

test.beforeEach(resetDemo);

/** Aino is ill; Paula offers 07:45 Kallio to the top 3 (Mikko, Elina, Ville). */
async function offerFirstVisit(page: Page): Promise<void> {
  await signIn(page, "paula");
  const panel = await reportSickOnBoard(page, "aino");
  await expect(panel.getByText(/^07:45–/)).toBeVisible();
  await panel.getByRole("button", { name: "Tarjoa 3 parhaalle" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Tarjous lähetetty: Mikko, Elina, Ville" })).toBeVisible();
  // The visit stays uncovered while they decide; the panel moves on to the next one.
  await expect(panel.getByText(/^07:45–/)).toBeHidden();
  await closePanel(page);
  await expectUncovered(page, 4);
  await expect(uncoveredLane(page)).toContainText(/Tarjottu 3 siivoojalle · 1[45] min aikaa/);
}

test("Mikko accepts the offer on his phone and the board updates live", async ({ page, browser }) => {
  await offerFirstVisit(page);

  const mikko = await openAs(browser, "mikko", { phone: true });
  const phone = mikko.page;
  await expect(phone.getByRole("heading", { name: "Tarjotut käynnit (1)" })).toBeVisible();
  await phone.getByRole("button", { name: /^Ota käynti: 07:45/ }).click();
  await expect(phone.getByRole("heading", { name: /^Tarjotut käynnit/ })).toBeHidden();
  await expect(phone.getByText("Uusi sinulle")).toBeVisible();

  // Paula did nothing: the board follows, and says who took it.
  await expectUncovered(page, 3);
  await expect(page.getByRole("status").filter({ hasText: /^Mikko Salonen otti tarjotun käynnin 07:45/ })).toBeVisible();
  await expect(page.getByRole("listitem", { name: /^07:45–.*, Katettu\./ })).toBeVisible();
  await mikko.context.close();
});

test("an offer nobody answers expires and the visit is back to plain uncovered", async ({ page, browser }) => {
  await offerFirstVisit(page);
  const mikko = await openAs(browser, "mikko", { phone: true });
  await expect(mikko.page.getByRole("heading", { name: "Tarjotut käynnit (1)" })).toBeVisible();

  // Test-only: make the offers 15 minutes old instead of waiting.
  psql("update public.offers set expires_at = now() - interval '1 second' where status = 'open';");

  await expect(uncoveredLane(page)).toContainText("Tarjous vanheni – kukaan ei vastannut");
  await expectUncovered(page, 4);
  await expect(mikko.page.getByRole("heading", { name: /^Tarjotut käynnit/ })).toBeHidden();

  // Paula can offer it again (or choose someone directly).
  await page.getByRole("button", { name: /^Etsi sijainen: 07:45–/ }).click();
  await expect(page.getByRole("dialog", { name: "Etsi sijainen" }).getByRole("button", { name: "Tarjoa 3 parhaalle" })).toBeVisible();
  await mikko.context.close();
});
