/**
 * Automated accessibility check (axe-core, WCAG 2.1 A/AA rules) on every
 * screen and its important states. Any violation fails the test.
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { closePanel, openAs, panelGoTo, reportSickOnBoard, resetDemo, signIn } from "./fixtures";

test.beforeEach(resetDemo);

async function expectNoViolations(page: Page, what: string) {
  // Let entrance animations finish, so axe reads final colours.
  await page.waitForTimeout(600);
  const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const summary = result.violations.map(
    (v) => `${v.id} (${v.impact}): ${v.help}\n    ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join("\n    ")}`,
  );
  expect(summary, `${what}\n${summary.join("\n")}`).toEqual([]);
}

test("login page", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Kirjaudu: Paula Paavola" })).toBeVisible();
  await expectNoViolations(page, "login");
});

test("dispatcher board, coverage panel and dialogs", async ({ page }) => {
  await signIn(page, "paula");
  await expectNoViolations(page, "board, calm");
  const panel = await reportSickOnBoard(page, "aino");
  await expectNoViolations(page, "coverage panel on 07:45");
  await panelGoTo(panel, "10:30");
  await expectNoViolations(page, "coverage panel, no candidate");
  await panelGoTo(panel, "14:15");
  await panel.getByRole("button", { name: "Hyväksy Leena Virtanen poikkeusluvalla" }).click();
  await expectNoViolations(page, "override dialog");
  await page.keyboard.press("Escape");
  await closePanel(page);
  await expectNoViolations(page, "board after sick report");
});

test("supervisor and cleaner screens", async ({ page, browser }) => {
  await signIn(page, "paula");
  const panel = await reportSickOnBoard(page, "aino");
  await panel.getByRole("button", { name: "Tarjoa 3 parhaalle" }).click();
  await panelGoTo(panel, "14:15");
  await panel.getByRole("button", { name: "Hyväksy Leena Virtanen poikkeusluvalla" }).click();
  await page.getByLabel("Perustelu (pakollinen)").fill("Tuttu asiakas, suostui");
  await page.getByRole("button", { name: "Hyväksy poikkeusluvalla" }).click();
  await closePanel(page);

  const olli = await openAs(browser, "olli");
  await expectNoViolations(olli.page, "supervisor");
  await olli.context.close();
  const mikko = await openAs(browser, "mikko", { phone: true });
  await expectNoViolations(mikko.page, "cleaner phone with an offer");
  await mikko.context.close();
  const phoneBoard = await openAs(browser, "paula", { phone: true });
  await expectNoViolations(phoneBoard.page, "board on a phone");
  await phoneBoard.context.close();
});

test("keyboard only: skip link first, then cover a visit without a mouse", async ({ page }) => {
  await signIn(page, "paula");
  // A fresh load: Tab starts from the top of the page.
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Työnjohto" })).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Siirry sisältöön" })).toBeFocused();

  await reportSickOnBoard(page, "aino");
  await closePanel(page);
  await page.getByRole("button", { name: /^Etsi sijainen: 07:45–/ }).focus();
  await page.keyboard.press("Enter");
  const panel = page.getByRole("dialog", { name: "Etsi sijainen" });
  await expect(panel.getByText(/^07:45–/)).toBeVisible();
  await panel.getByRole("button", { name: "Hyväksy Mikko Salonen" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Kattamatta (3)", includeHidden: true })).toBeAttached();
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
});
