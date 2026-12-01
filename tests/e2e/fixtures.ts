/**
 * Shared steps for the end-to-end tests. Each test starts from the seed
 * (reset_demo) with fresh browser contexts, signs people in through the
 * real login page and works only through the UI. The two exceptions, both
 * test-only, are the reset itself and making an offer "15 minutes old".
 */
import { execFileSync } from "node:child_process";
import { expect, type Browser, type BrowserContext, type Locator, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { DEMO_PASSWORD } from "../../src/lib/demoAccounts";

const API = "http://127.0.0.1:54321";
// The local stack's key (not a secret). CI passes the one `supabase status` reports.
const KEY =
  process.env.SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";
const DB_CONTAINER = "supabase_db_kotova-vuorodemo";

export const PEOPLE = {
  paula: { name: "Paula Paavola", email: "tyonjohto@vuorokone.example", heading: "Työnjohto" },
  olli: { name: "Olli Ojala", email: "esihenkilo@vuorokone.example", heading: "Esihenkilö" },
  aino: { name: "Aino Lehtinen", email: "aino@vuorokone.example", heading: "Hei Aino!" },
  mikko: { name: "Mikko Salonen", email: "mikko@vuorokone.example", heading: "Hei Mikko!" },
} as const;
export type Person = keyof typeof PEOPLE;

/** Puts the shared database back to the seed day. */
export async function resetDemo(): Promise<void> {
  const client = createClient(API, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await client.auth.signInWithPassword({ email: PEOPLE.paula.email, password: DEMO_PASSWORD });
  if (error) throw error;
  const reset = await client.rpc("reset_demo");
  if (reset.error) throw reset.error;
  await client.auth.signOut();
}

/** Test-only change straight in the local database (as postgres). */
export function psql(sql: string): void {
  execFileSync("docker", ["exec", "-i", DB_CONTAINER, "psql", "-U", "postgres", "-At", "-v", "ON_ERROR_STOP=1"], {
    input: sql,
    encoding: "utf8",
  });
}

/** Signs in with the one-tap demo button and waits for the person's start page to be live. */
export async function signIn(page: Page, who: Person): Promise<Page> {
  await page.goto("/");
  await page.getByRole("button", { name: `Kirjaudu: ${PEOPLE[who].name}` }).click();
  await expect(page.getByRole("heading", { level: 1, name: PEOPLE[who].heading })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Live" })).toBeVisible();
  return page;
}

/** A separate browser (own session) for one person, e.g. a cleaner's phone. */
export async function openAs(
  browser: Browser,
  who: Person,
  opts: { phone?: boolean } = {},
): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({
    locale: "fi-FI",
    timezoneId: "Europe/Helsinki",
    ...(opts.phone ? { viewport: { width: 360, height: 800 }, hasTouch: true } : {}),
  });
  const page = await context.newPage();
  await signIn(page, who);
  return { context, page };
}

// ------------------------------------------------------------------ dispatcher board

/** The "Kattamatta (n)" lane at the top of the board. */
export const uncoveredLane = (page: Page): Locator =>
  page.locator("section").filter({ has: page.getByRole("heading", { name: /^Kattamatta \(\d+\)$/ }) });

/** Checks the lane's count; works while the coverage panel covers the board, too. */
export async function expectUncovered(page: Page, count: number): Promise<void> {
  const heading = (name: string | RegExp) => page.getByRole("heading", { name, includeHidden: true });
  if (count === 0) await expect(heading(/^Kattamatta \(\d+\)$/)).toHaveCount(0);
  else await expect(heading(`Kattamatta (${count})`)).toBeAttached();
}

/** Reports a cleaner sick from the board's ⋮ menu; the coverage panel opens by itself. */
export async function reportSickOnBoard(page: Page, who: Person, reason = ""): Promise<Locator> {
  await page.getByRole("button", { name: `Toiminnot: ${PEOPLE[who].name}` }).click();
  await page.getByRole("menuitem", { name: "Ilmoita sairauspoissaolo" }).click();
  const dialog = page.getByRole("dialog", { name: `Ilmoitetaanko ${PEOPLE[who].name} sairaaksi?` });
  if (reason) await dialog.getByLabel("Lisätieto (vapaaehtoinen)").fill(reason);
  await dialog.getByRole("button", { name: "Ilmoita sairaaksi" }).click();
  await expect(dialog).toBeHidden();
  return coveragePanel(page);
}

export const coveragePanel = (page: Page): Locator => page.getByRole("dialog", { name: "Etsi sijainen" });

/** Moves the open coverage panel to the visit that starts at `time` (e.g. "14:15"). */
export async function panelGoTo(panel: Locator, time: string): Promise<void> {
  const target = panel.getByText(new RegExp(`^${time}–`));
  const next = panel.getByRole("button", { name: "Seuraava käynti" });
  // The panel may still be moving on after the last action: give it a moment.
  if (await target.waitFor({ timeout: 1000 }).then(() => true, () => false)) return;
  const prev = panel.getByRole("button", { name: "Edellinen käynti" });
  while (await prev.isEnabled()) await prev.click();
  for (let i = 0; i < 10; i++) {
    if (await target.isVisible()) return;
    if (!(await next.isEnabled())) break;
    await next.click();
  }
  throw new Error(`visit at ${time} not found in the coverage panel`);
}

export async function closePanel(page: Page): Promise<void> {
  await coveragePanel(page).getByRole("button", { name: "Sulje" }).first().click();
  await expect(coveragePanel(page)).toBeHidden();
}

/** The number on one of the board's counters (Kattamatta, Katettu, Poikkeus, Suunniteltu, Muut). */
export async function counter(page: Page, label: string): Promise<number> {
  const box = page.getByRole("group", { name: "Päivän tilanne" }).locator("> div").filter({ hasText: label });
  return Number((await box.locator(".sr-only").textContent())?.trim());
}

export const outbox = (page: Page): Locator =>
  page.locator("section").filter({ has: page.getByRole("heading", { name: /^Lähtevät/, includeHidden: true }) });

/** True when the page cannot be scrolled sideways. */
export async function hasNoSideScroll(page: Page): Promise<boolean> {
  return page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
}
