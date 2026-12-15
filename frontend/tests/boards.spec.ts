import { expect, test, type Page } from "@playwright/test";

const register = async (page: Page, username: string) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Create an account" }).click();
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password").fill("long-secret");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(5);
};

const uniqueName = (prefix: string) => `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

test("a new account manages several boards", async ({ page }) => {
  page.on("dialog", (dialog) => dialog.accept());
  await register(page, uniqueName("boards"));
  const nav = page.getByRole("navigation", { name: "Boards" });
  await expect(nav.getByRole("button", { name: "My board", exact: true })).toHaveAttribute("aria-current", "page");

  await nav.getByRole("button", { name: /new board/i }).click();
  await nav.getByLabel("Board name").fill("Launch plan");
  await nav.getByLabel("Board name").press("Enter");
  await expect(page.getByLabel("Board title")).toHaveValue("Launch plan");

  const firstColumn = page.locator('[data-testid^="column-"]').first();
  await firstColumn.getByRole("button", { name: /add a card/i }).click();
  await firstColumn.getByPlaceholder("Card title").fill("Only on launch");
  await firstColumn.getByRole("button", { name: /add card/i }).click();
  await expect(firstColumn.getByText("Only on launch")).toBeVisible();

  await nav.getByRole("button", { name: "My board", exact: true }).click();
  await expect(page.getByLabel("Board title")).toHaveValue("My board");
  await expect(page.getByText("Only on launch")).toHaveCount(0);

  const title = page.getByLabel("Board title");
  await title.fill("Personal");
  await title.press("Enter");
  await expect(nav.getByRole("button", { name: "Personal", exact: true })).toBeVisible();

  await page.reload();
  await expect(nav.getByRole("button", { name: "Personal", exact: true })).toBeVisible();
  await nav.getByRole("button", { name: "Launch plan", exact: true }).click();
  await expect(page.getByText("Only on launch")).toBeVisible();

  await nav.getByRole("button", { name: "Launch plan", exact: true }).hover();
  await nav.getByRole("button", { name: "Delete Launch plan" }).click();
  await expect(nav.getByRole("button", { name: "Launch plan", exact: true })).toHaveCount(0);
  await expect(page.getByLabel("Board title")).toHaveValue("Personal");
});

test("accounts do not see each other's boards", async ({ browser }) => {
  const first = await browser.newPage();
  await register(first, uniqueName("alice"));
  const nav = first.getByRole("navigation", { name: "Boards" });
  await nav.getByRole("button", { name: /new board/i }).click();
  await nav.getByLabel("Board name").fill("Alice secret");
  await nav.getByLabel("Board name").press("Enter");
  await expect(first.getByLabel("Board title")).toHaveValue("Alice secret");

  const second = await browser.newPage();
  await register(second, uniqueName("bob"));
  await expect(second.getByRole("navigation", { name: "Boards" }).getByRole("button", { name: "Alice secret" })).toHaveCount(0);
});

test("a taken username cannot be registered", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Create an account" }).click();
  await page.getByLabel("Username").fill("user");
  await page.getByLabel("Password").fill("long-secret");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("That username is taken")).toBeVisible();
});
