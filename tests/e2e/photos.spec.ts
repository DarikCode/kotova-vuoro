import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import { expectAccessible, signIn } from "./helpers";

// Seeded by supabase/seed.sql with a demo photo. The test puts the same
// picture back, so the demo team looks the same afterwards.
const MARCO = "marco@vuorokone.example";
const MARCO_PHOTO = fileURLToPath(new URL("../../supabase/seed-avatars/20000000-0000-4000-a000-000000000019/photo.jpg", import.meta.url));

const photo = 'main img[src*="/storage/v1/object/sign/avatars/"]';

test("a cleaner changes, removes and adds their profile photo", async ({ page }) => {
  await signIn(page, MARCO);
  await page.goto("/my/profile");

  // The seeded photo shows, on the profile and on the Today screen.
  await expect(page.locator(photo).first()).toBeVisible();
  const before = await page.locator(photo).first().getAttribute("src");

  // Change it: a new file, so a new link.
  await page.locator('input[type="file"]').setInputFiles(MARCO_PHOTO);
  await expect(page.getByText("Kuva tallennettu.")).toBeVisible();
  await expect(page.locator(photo).first()).not.toHaveAttribute("src", before!);
  await expectAccessible(page);

  // Remove it: initials again, and the button offers to add one.
  await page.getByRole("button", { name: "Poista kuva" }).click();
  await expect(page.getByText("Kuva poistettu.")).toBeVisible();
  await expect(page.locator(photo)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Lisää kuva" })).toBeVisible();

  // A file that is not a picture is refused before anything is sent.
  await page.locator('input[type="file"]').setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hei") });
  await expect(page.getByRole("alert")).toHaveText("Valitse kuvatiedosto.");

  // Add it back.
  await page.locator('input[type="file"]').setInputFiles(MARCO_PHOTO);
  await expect(page.getByText("Kuva tallennettu.")).toBeVisible();
  await page.goto("/my");
  await expect(page.locator(photo).first()).toBeVisible();
});
