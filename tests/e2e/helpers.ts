import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

const INBOX = "http://127.0.0.1:55324";

/** A fresh, never-real address (reserved .example domain) for each test run. */
export const freshEmail = (who: string) => `${who}-${Date.now()}-${Math.floor(Math.random() * 1e4)}@vuorokone.example`;

async function newestMessage(email: string): Promise<{ ID: string } | undefined> {
  const res = await fetch(`${INBOX}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}&limit=1`);
  const { messages } = (await res.json()) as { messages: { ID: string }[] };
  return messages?.[0];
}

/** The id of the newest email to `email` right now; pass it to signInLink to wait for a newer one. */
export async function lastMessageId(email: string): Promise<string | null> {
  return (await newestMessage(email))?.ID ?? null;
}

/** Waits for a sign-in link newer than `afterId`, from the local test inbox. */
export async function signInLink(email: string, afterId: string | null): Promise<string> {
  for (let i = 0; i < 40; i++) {
    const m = await newestMessage(email);
    if (m && m.ID !== afterId) {
      const full = (await (await fetch(`${INBOX}/api/v1/message/${m.ID}`)).json()) as { Text: string; HTML: string };
      const link = `${full.Text}\n${full.HTML}`.match(/https?:\/\/[^\s"<>]+verify[^\s"<>]+/)?.[0];
      if (link) return link.replaceAll("&amp;", "&");
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`no sign-in link for ${email}`);
}

/** Switches the sign-in page from password to email link. */
export async function useEmailLink(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Kirjaudu sähköpostilinkillä" }).click();
}

/** Signs in through the real email-link flow, in Finnish. */
export async function signIn(page: Page, email: string): Promise<void> {
  await page.goto("/login");
  await useEmailLink(page);
  await page.getByLabel("Sähköpostiosoite").fill(email);
  const before = await lastMessageId(email);
  const sent = page.getByRole("heading", { name: "Katso sähköpostisi" });
  // The same address may ask for a new link only once a second; tests that
  // sign in back to back wait and ask again, as a person would.
  for (let attempt = 0; attempt < 4; attempt++) {
    await page.getByRole("button", { name: "Lähetä kirjautumislinkki" }).click();
    const ok = await sent
      .waitFor({ state: "visible", timeout: 2500 })
      .then(() => true)
      .catch(() => false);
    if (ok) break;
    await page.waitForTimeout(1200);
  }
  await expect(sent).toBeVisible();
  await page.goto(await signInLink(email, before));
  // Wait until the link has been exchanged for a session and the app moved on.
  await page.waitForURL((url) => !url.pathname.startsWith("/auth/") && !url.pathname.startsWith("/login"));
}

/**
 * Waits until nothing is mid-animation. A dialog that is still fading in has
 * half-transparent text, which an accessibility scan would wrongly report as
 * low contrast (seen in WebKit).
 */
async function settle(page: Page): Promise<void> {
  await page.waitForFunction(
    () => {
      if (document.getAnimations().some((a) => a.playState === "running")) return false;
      return [...document.querySelectorAll<HTMLElement>('[role="dialog"]')].every((el) => {
        const s = getComputedStyle(el);
        return s.opacity === "1" && (s.filter === "none" || s.filter === "");
      });
    },
    undefined,
    { timeout: 5000 },
  );
}

/**
 * No WCAG A/AA violations on the current screen.
 *
 * Skipped in Firefox: after axe-core has scanned some screens, the next
 * keystroke segfaults Playwright's Firefox content process (reproduced on
 * macOS and Linux; the same steps without the scan never crash, and no part
 * of the page removed in bisection changed it). Chromium and WebKit run the
 * scan on every screen, so the accessibility coverage is unchanged, and
 * Firefox still runs every functional step.
 */
export async function expectAccessible(page: Page): Promise<void> {
  if (page.context().browser()?.browserType().name() === "firefox") return;
  await settle(page);
  const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
}
