import { expect, test } from "@playwright/test";
import { signIn } from "./auth";

test("wrong password shows an error", async ({ page }) => {
  await signIn(page, "wrong");
  await expect(page.getByText("Invalid username or password")).toBeVisible();
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(0);
});

test("sign in, reload, and log out", async ({ page }) => {
  await signIn(page);
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(5);

  await page.reload();
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(5);

  await page.getByRole("button", { name: /log out/i }).click();
  await expect(page.getByLabel("Username")).toBeVisible();

  await page.reload();
  await expect(page.getByLabel("Username")).toBeVisible();
});
