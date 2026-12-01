/**
 * The dispatcher's main flows (seed scenarios in src/lib/seed.ts):
 * Aino falls ill at 07:00 and her four visits must be covered.
 */
import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  closePanel,
  counter,
  expectUncovered,
  openAs,
  outbox,
  panelGoTo,
  reportSickOnBoard,
  resetDemo,
  signIn,
} from "./fixtures";

test.beforeEach(resetDemo);

/** "Hyväksy <first> <last>": a normal approval, not the override button. */
const approveTop = (panel: Locator) => panel.getByRole("button", { name: /^Hyväksy \S+ \S+$/ }).first();

test("happy path: three approvals leave three SMS drafts in the outbox", async ({ page }) => {
  await signIn(page, "paula");
  const panel = await reportSickOnBoard(page, "aino", "Kuumetta");
  await expectUncovered(page, 4);

  // 07:45 Kallio: Mikko knows the customer, so he is first.
  await expect(panel.getByText(/^07:45–/)).toBeVisible();
  await expect(approveTop(panel)).toHaveAccessibleName("Hyväksy Mikko Salonen");
  await approveTop(panel).click();

  // The panel moves on by itself; 10:30 has nobody, so skip ahead to 14:15 and 18:00.
  await panelGoTo(panel, "14:15");
  await approveTop(panel).click();
  await panelGoTo(panel, "18:00");
  await approveTop(panel).click();
  await expect(panel.getByText(/^10:30–/)).toBeVisible();
  await closePanel(page);

  await expectUncovered(page, 1);
  const drafts = outbox(page);
  await expect(drafts.getByRole("heading", { name: "Lähtevät (3)" })).toBeVisible();
  await expect(drafts.getByText("Tekstiviesti siivoojalle")).toHaveCount(3);
  await expect(drafts.getByRole("listitem").filter({ hasText: "Mikko Salonen" })).toContainText("07:45");
});

test("override: a written reason is required, the visit is flagged, and the supervisor approves it", async ({ page, browser }) => {
  await signIn(page, "paula");
  const panel = await reportSickOnBoard(page, "aino");
  await panelGoTo(panel, "14:15");

  // Leena knows the customer but would go over her weekly hours.
  await panel.getByRole("button", { name: "Hyväksy Leena Virtanen poikkeusluvalla" }).click();
  const dialog = page.getByRole("dialog", { name: "Poikkeuslupa: Leena Virtanen" });
  await expect(dialog).toContainText("yli");
  const confirm = dialog.getByRole("button", { name: "Hyväksy poikkeusluvalla" });
  await expect(confirm).toBeDisabled();
  await dialog.getByLabel("Perustelu (pakollinen)").fill("ok");
  await expect(confirm).toBeDisabled();
  await dialog.getByLabel("Perustelu (pakollinen)").fill("Tuttu asiakas, Leena suostui");
  await confirm.click();
  await closePanel(page);

  const flagged = page.getByRole("listitem", { name: /^14:15–.*, Poikkeus\. .*Poikkeus: Tuttu asiakas, Leena suostui$/ });
  await expect(flagged).toBeVisible();
  expect(await counter(page, "Poikkeus")).toBe(1);

  // Olli sees it in his queue with the reason, and approves.
  const olli = await openAs(browser, "olli");
  const queue = olli.page.locator("section").filter({ has: olli.page.getByRole("heading", { name: "Hyväksyttävät (1)" }) });
  await expect(queue).toContainText("Tuttu asiakas, Leena suostui");
  await queue.getByRole("button", { name: "Hyväksy" }).click();
  await expect(olli.page.getByRole("heading", { name: "Hyväksyttävät (0)" })).toBeVisible();

  // Paula's board follows live: no longer an exception, just covered.
  await expect(page.getByRole("listitem", { name: /^14:15–.*, Katettu\./ })).toBeVisible();
  expect(await counter(page, "Poikkeus")).toBe(0);
  await olli.context.close();
});

test("no candidate: shifting the time, moving the day and escalating all work", async ({ page }) => {
  await signIn(page, "paula");
  const panel = await reportSickOnBoard(page, "aino");
  await panelGoTo(panel, "10:30");
  await expect(panel.getByRole("heading", { name: "Kukaan ei voi ottaa käyntiä tähän aikaan" })).toBeVisible();

  // 1. Shift to 12:30: Jari fits then, and the panel stays on the visit.
  await panel.getByRole("button", { name: /^Klo 12:30/ }).click();
  await expect(panel.getByText(/^12:30–/)).toBeVisible();
  await expect(approveTop(panel)).toHaveAccessibleName("Hyväksy Jari Nieminen");
  await expect(outbox(page).getByText("Viesti asiakkaalle")).toHaveCount(1);
  await closePanel(page);

  // 2. Undo, then move it to another day instead.
  await undoButton(page).click();
  await expect(page.getByRole("listitem").filter({ hasText: /^10:30–/ }).first()).toBeVisible();
  await uncoveredFind(page, "10:30");
  await panel.getByRole("button", { name: /^Siirrä toiselle päivälle/ }).click();
  await expect(panel.getByText(/^10:30–/)).toBeHidden();
  await closePanel(page);
  await expectUncovered(page, 3);
  expect(await counter(page, "Muut")).toBe(1);

  // 3. Undo, then escalate it to the supervisor.
  await undoButton(page).click();
  await expectUncovered(page, 4);
  await uncoveredFind(page, "10:30");
  await panel.getByRole("button", { name: /^Eskaloi esihenkilölle/ }).click();
  await closePanel(page);
  await expectUncovered(page, 3);
  expect(await counter(page, "Muut")).toBe(1);
  await expect(page.locator('section[aria-labelledby="log-title"]')).toContainText(/10:30 .* eskaloitiin esihenkilölle/);
});

test("second sick report: Mikko's new visit goes back to the lane with his own, without overlaps", async ({ page }) => {
  await signIn(page, "paula");
  const panel = await reportSickOnBoard(page, "aino");
  await approveTop(panel).click(); // 07:45 → Mikko
  await closePanel(page);
  await expectUncovered(page, 3);

  const again = await reportSickOnBoard(page, "mikko");
  // Aino's remaining 3 + 07:45 again + Mikko's own 2.
  await expectUncovered(page, 6);
  await expect(again.getByText(/^07:45–/)).toBeVisible();
  // Recalculated: neither sick cleaner is offered for any of the six visits.
  const next = again.getByRole("button", { name: "Seuraava käynti" });
  for (let n = 1; n <= 6; n++) {
    await expect(again.getByText(`Käynti ${n}/6`)).toBeVisible();
    await expect(again.getByRole("button", { name: /Aino Lehtinen|Mikko Salonen/ })).toHaveCount(0);
    if (n < 6) await next.click();
  }
  // Cover 07:45 again: the server accepts it, so nobody is double-booked.
  await panelGoTo(again, "07:45");
  await approveTop(again).click();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await closePanel(page);
  await expectUncovered(page, 5);
});

/** The toolbar's undo (the toast has one too). */
const undoButton = (page: Page) => page.locator("#main").getByRole("button", { name: "Kumoa", exact: true });

async function uncoveredFind(page: Page, time: string) {
  await page.getByRole("button", { name: new RegExp(`^Etsi sijainen: ${time}–`) }).click();
}
