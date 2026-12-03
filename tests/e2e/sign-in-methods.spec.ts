import { expect, test, type Page } from "@playwright/test";
import { expectAccessible, signIn } from "./helpers";

// Seeded by supabase/seed.sql; no other test signs in as these two.
const AINO = "aino@vuorokone.example";
const SUPERVISOR = "supervisor@vuorokone.example";
const OWNER = "owner@vuorokone.example";

async function signOut(page: Page) {
  await page.goto("/profile");
  await page.getByRole("button", { name: "Kirjaudu ulos" }).click();
  await expect(page).toHaveURL(/\/login/);
}

test("save a phone number in the profile, then sign in with it", async ({ page }) => {
  const password = `puhelin-${Date.now()}`;
  // A new number each run: the stack is not reset between runs.
  const local = `050${String(Math.floor(Math.random() * 1e7)).padStart(7, "0")}`;
  await signIn(page, AINO);

  // Aino is a cleaner: her profile is in the cleaner's view.
  await page.goto("/my/profile");
  const pw = page.getByRole("region", { name: "Salasana" });
  await pw.getByLabel("Uusi salasana", { exact: true }).fill(password);
  await pw.getByLabel("Uusi salasana uudelleen").fill(password);
  await pw.getByRole("button", { name: "Tallenna salasana" }).click();
  await expect(page.getByText("Salasana tallennettu.")).toBeVisible();

  const methods = page.getByRole("region", { name: "Kirjautumistavat" });
  await methods.getByLabel("Puhelinnumero kirjautumiseen").fill("12");
  await methods.getByRole("button", { name: "Tallenna numero" }).click();
  await expect(methods.getByText("Tarkista puhelinnumero")).toBeVisible();
  await methods.getByLabel("Puhelinnumero kirjautumiseen").fill(local);
  await methods.getByRole("button", { name: "Tallenna numero" }).click();
  await expect(page.getByText("Puhelinnumero tallennettu.")).toBeVisible();
  await expectAccessible(page);

  await page.getByRole("button", { name: "Kirjaudu ulos" }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.getByRole("radio", { name: "Puhelinnumero" }).click();
  await page.getByLabel("Puhelinnumero").fill(local);
  await page.getByLabel("Salasana", { exact: true }).fill("väärä-salasana");
  await page.getByRole("button", { name: "Kirjaudu sisään" }).click();
  await expect(page.getByRole("alert")).toHaveText("Puhelinnumero tai salasana on väärin.");

  await page.getByLabel("Salasana", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Näytä salasana" }).click();
  await expect(page.getByLabel("Salasana", { exact: true })).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Kirjaudu sisään" }).click();
  await expect(page).not.toHaveURL(/\/login/);
});

test("sign in on another screen by scanning a QR code with a signed-in phone", async ({ page, browser }) => {
  // The screen that wants to sign in.
  await page.goto("/login");
  await expectAccessible(page);
  const started = page.waitForResponse((r) => r.url().includes("/functions/v1/sign-in") && r.request().postData()?.includes("qr-start") === true);
  await page.getByRole("button", { name: "QR-koodi" }).click();
  const { url, number } = (await (await started).json()) as { url: string; number: number };
  await expect(page.getByRole("img", { name: "QR-koodi kirjautumiseen" })).toBeVisible();
  await expect(page.getByTestId("qr-number")).toHaveText(String(number));
  await expectAccessible(page);

  // The phone: not signed in yet, so it signs in first and comes back.
  const phone = await browser.newContext({ locale: "fi-FI", timezoneId: "Europe/Helsinki", serviceWorkers: "block" });
  const p = await phone.newPage();
  const path = url.replace(/^https?:\/\/[^/]+/, "");
  await p.goto(path);
  await expect(p).toHaveURL(/\/login\?next=/);
  await signIn(p, SUPERVISOR);
  await p.goto(path);
  await expect(p.getByRole("heading", { name: "Kirjaudutaanko toisella laitteella?" })).toBeVisible();
  await expectAccessible(p);
  await p.getByRole("button", { name: `Numero ${number}` }).click();
  await expect(p.getByText("Valmis! Toinen laite kirjautuu nyt tunnuksellesi.")).toBeVisible();

  // The first screen is now signed in as the supervisor.
  await expect(page).not.toHaveURL(/\/login/, { timeout: 15_000 });
  await page.goto("/profile");
  await expect(page.getByText(SUPERVISOR)).toBeVisible();

  // The same code can't be used again.
  await p.reload();
  await expect(p.getByText("Tämä koodi on jo käytetty.")).toBeVisible();
  await phone.close();
});

test("a wrong number on the phone stops the QR sign-in", async ({ page, browser }) => {
  await page.goto("/login");
  const started = page.waitForResponse((r) => r.url().includes("/functions/v1/sign-in") && r.request().postData()?.includes("qr-start") === true);
  await page.getByRole("button", { name: "QR-koodi" }).click();
  const { url, number } = (await (await started).json()) as { url: string; number: number };

  const phone = await browser.newContext({ locale: "fi-FI", timezoneId: "Europe/Helsinki", serviceWorkers: "block" });
  const p = await phone.newPage();
  await signIn(p, SUPERVISOR);
  await p.goto(url.replace(/^https?:\/\/[^/]+/, ""));
  const wrong = p.getByRole("button", { name: /^Numero / }).filter({ hasNotText: String(number) }).first();
  await wrong.click();
  await expect(p.getByText("Numero ei täsmännyt")).toBeVisible();
  await expect(page.getByText("Kirjautuminen hylättiin puhelimessa.")).toBeVisible({ timeout: 15_000 });
  await phone.close();
});

test.describe("passkeys", () => {
  // WebAuthn needs a host name, not an IP address, and a virtual
  // authenticator, which only Chromium's DevTools protocol offers.
  test.skip(({ browserName }) => browserName !== "chromium", "virtual authenticator is Chromium only");
  test.use({ baseURL: "http://localhost:4174" });

  test("add Face ID / Touch ID in the profile, then sign in with it", async ({ page, context }) => {
    const cdp = await context.newCDPSession(page);
    await cdp.send("WebAuthn.enable");
    await cdp.send("WebAuthn.addVirtualAuthenticator", {
      options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true },
    });

    await signIn(page, OWNER);
    await page.goto("/profile");
    const methods = page.getByRole("region", { name: "Kirjautumistavat" });
    // Keys left by an earlier run belong to an authenticator that is gone.
    await expect(methods.getByRole("button", { name: "Lisää tämä laite" })).toBeVisible();
    const old = methods.getByRole("button", { name: /^Poista tunniste:/ });
    while ((await old.count()) > 0) {
      const n = await old.count();
      await old.first().click();
      await expect(old).toHaveCount(n - 1);
    }
    await methods.getByRole("button", { name: "Lisää tämä laite" }).click();
    await expect(page.getByText(/Tunniste lisätty/)).toBeVisible();
    await expect(methods.getByRole("button", { name: /^Poista tunniste:/ })).toHaveCount(1);
    await expectAccessible(page);

    await signOut(page);
    await page.getByRole("button", { name: "Face ID / Touch ID" }).click();
    await expect(page).toHaveURL(/\/profile$/);
    await expect(page.getByText(OWNER)).toBeVisible();

    await page.goto("/profile");
    await methods.getByRole("button", { name: /^Poista tunniste:/ }).click();
    await expect(page.getByText("Tunniste poistettu.")).toBeVisible();
    await expect(methods.getByText("Ei vielä tunnisteita.")).toBeVisible();
  });
});

test.describe("Google and X", () => {
  test("until switched on in Supabase, the buttons only say they are coming", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: "Kirjaudu Google-tilillä" }).click();
    await expect(page.getByRole("alert")).toHaveText(/Google-kirjautuminen tulossa pian/);
    await page.getByRole("button", { name: "Kirjaudu X-tilillä" }).click();
    await expect(page.getByRole("alert")).toHaveText(/X-kirjautuminen tulossa pian/);
    await expect(page).toHaveURL(/\/login/);
    await expectAccessible(page);
  });

  test("a button leaves for the provider and comes back to the app", async ({ page }) => {
    // The local stack has no Google or X keys; pretend Supabase has them switched on.
    await page.route("**/auth/v1/settings", async (route) => {
      const res = await route.fetch();
      const body = await res.json();
      await route.fulfill({ response: res, json: { ...body, external: { ...body.external, google: true, x: true } } });
    });
    const leaving = page.waitForRequest((r) => r.url().includes("/auth/v1/authorize"));
    await page.route("**/auth/v1/authorize**", (route) => route.abort());

    await page.goto("/login?next=%2Fweek");
    await expect(page.getByRole("button", { name: "Kirjaudu X-tilillä" })).toBeVisible();
    await expectAccessible(page);
    await page.getByRole("button", { name: "Kirjaudu Google-tilillä" }).click();

    const url = new URL((await leaving).url());
    expect(url.searchParams.get("provider")).toBe("google");
    const back = new URL(url.searchParams.get("redirect_to")!);
    expect(back.pathname).toBe("/auth/callback");
    expect(back.searchParams.get("next")).toBe("/week");
  });

  test("an account without an invitation is told so", async ({ page }) => {
    await page.goto("/auth/callback?error=server_error&error_description=This+email+address+has+not+been+invited+to+Vuorokone.");
    await expect(page.getByText("Tällä tilillä ei ole kutsua Vuorokoneeseen.")).toBeVisible();
    await page.goto("/auth/callback#error=access_denied&error_description=denied");
    await expect(page.getByText("Kirjautuminen peruttiin.")).toBeVisible();
  });
});
