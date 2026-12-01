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

/** Signs in through the real email-link flow, in Finnish. */
export async function signIn(page: Page, email: string): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Sähköpostiosoite").fill(email);
  const before = await lastMessageId(email);
  await page.getByRole("button", { name: "Lähetä kirjautumislinkki" }).click();
  await expect(page.getByRole("heading", { name: "Katso sähköpostisi" })).toBeVisible();
  await page.goto(await signInLink(email, before));
}

/** No WCAG A/AA violations on the current screen. */
export async function expectAccessible(page: Page): Promise<void> {
  const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
}
