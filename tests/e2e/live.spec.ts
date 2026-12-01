import { expect, test } from "@playwright/test";
import { expectUncovered, openAs, resetDemo, signIn } from "./fixtures";

test.beforeEach(resetDemo);

test("Aino reports sick on her phone and the dispatcher's board updates by itself", async ({ page, browser }) => {
  await signIn(page, "paula");
  await expectUncovered(page, 0);

  const aino = await openAs(browser, "aino", { phone: true });
  const phone = aino.page;
  await expect(phone.getByRole("heading", { name: "Päivän käynnit" })).toBeVisible();
  await phone.getByRole("button", { name: "Olen sairas" }).click();
  const dialog = phone.getByRole("dialog", { name: "Ilmoita sairauspoissaolo" });
  await dialog.getByRole("textbox").fill("Kuumetta");
  await dialog.getByRole("button", { name: "Ilmoita sairaaksi" }).click();
  await expect(phone.getByText("Työnjohto on saanut tiedon").first()).toBeVisible();

  // Nobody touched the board: it updates live and says why.
  await expectUncovered(page, 4);
  await expect(page.getByRole("status").filter({ hasText: "Aino Lehtinen ilmoitti sairastuneensa – 4 käyntiä kattamatta" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Toiminnot: Aino Lehtinen" })).toBeVisible();

  await aino.context.close();
});
