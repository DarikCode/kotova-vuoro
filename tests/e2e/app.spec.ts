/** Undo, reset, language switch and reload in the middle of a flow; phone width. */
import { expect, test } from "@playwright/test";
import {
  closePanel,
  expectUncovered,
  hasNoSideScroll,
  openAs,
  reportSickOnBoard,
  resetDemo,
  signIn,
  type Person,
} from "./fixtures";

test.beforeEach(resetDemo);

test("undo, switching to English, reloading and reset all keep the board consistent", async ({ page }) => {
  await signIn(page, "paula");
  const panel = await reportSickOnBoard(page, "aino");
  await panel.getByRole("button", { name: "Hyväksy Mikko Salonen" }).click();
  await closePanel(page);
  await expectUncovered(page, 3);

  // Language mid-flow: same data, other words.
  await page.getByRole("button", { name: "In English" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Dispatcher" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Uncovered (3)" })).toBeVisible();

  // Reload mid-flow: the work is on the server, the language choice in the browser.
  await page.reload();
  await expect(page.getByRole("heading", { name: "Uncovered (3)" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Suomeksi" })).toBeVisible();

  // Undo still works after the reload (the history is shared, on the server).
  await page.locator("#main").getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Uncovered (4)" })).toBeVisible();

  page.once("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: "Reset demo" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Demo reset to its starting state" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /^Uncovered \(\d+\)$/ })).toHaveCount(0);

  await page.getByRole("button", { name: "Suomeksi" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Työnjohto" })).toBeVisible();
});

test("phone width 360 × 800: no sideways scrolling on any screen", async ({ page, browser }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Kirjaudu: Paula Paavola" })).toBeVisible();
  expect(await hasNoSideScroll(page), "login page").toBe(true);

  // The busiest board: Aino is ill and four visits are in the lane.
  await signIn(page, "paula");
  await reportSickOnBoard(page, "aino");
  expect(await hasNoSideScroll(page), "coverage panel").toBe(true);
  await closePanel(page);
  await expectUncovered(page, 4);
  expect(await hasNoSideScroll(page), "dispatcher board").toBe(true);

  for (const who of ["aino", "mikko", "olli"] as Person[]) {
    const other = await openAs(browser, who, { phone: true });
    expect(await hasNoSideScroll(other.page), who).toBe(true);
    await other.context.close();
  }
});
