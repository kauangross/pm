import { expect, test, type Locator, type Page } from "@playwright/test";

const register = async (page: Page) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Create an account" }).click();
  await page.getByLabel("Username").fill(`focus-${Date.now()}-${Math.floor(Math.random() * 1000)}`);
  await page.getByLabel("Password").fill("long-secret");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(5);
};

const addCard = async (column: Locator, title: string, priority: string, dueDate = "") => {
  await column.getByRole("button", { name: /add a card/i }).click();
  await column.getByPlaceholder("Card title").fill(title);
  await column.getByLabel("Priority").selectOption(priority);
  await column.getByLabel("Due date").fill(dueDate);
  await column.getByRole("button", { name: /add card/i }).click();
  await expect(column.getByText(title)).toBeVisible();
};

const columns = (page: Page) => page.locator('[data-testid^="column-"]');

test("focus gathers urgent cards from every board and completes them", async ({ page }) => {
  await register(page);
  const nav = page.getByRole("navigation", { name: "Boards" });
  await addCard(columns(page).first(), "Overdue invoice", "medium", "2020-01-10");
  await addCard(columns(page).first(), "Someday idea", "low");
  await addCard(columns(page).first(), "Trip next year", "medium", "2099-05-01");

  await nav.getByRole("button", { name: /new board/i }).click();
  await nav.getByLabel("Board name").fill("Home");
  await nav.getByLabel("Board name").press("Enter");
  await expect(page.getByLabel("Board title")).toHaveValue("Home");
  await addCard(columns(page).nth(2), "Fix the sink", "high");

  await nav.getByRole("button", { name: "Focus" }).click();
  const overdue = page.getByRole("region", { name: "Overdue" });
  await expect(overdue.getByText("Overdue invoice")).toBeVisible();
  await expect(page.getByRole("region", { name: "High priority" }).getByText("Fix the sink")).toBeVisible();
  await expect(page.getByText("Someday idea")).toHaveCount(0);
  await expect(page.getByText("Trip next year")).toHaveCount(0);

  await page.getByRole("button", { name: "Mark Overdue invoice done" }).click();
  await expect(overdue).toHaveCount(0);

  await page.getByRole("button", { name: "Home · In Progress" }).click();
  await expect(page.getByLabel("Board title")).toHaveValue("Home");
  await nav.getByRole("button", { name: "My board", exact: true }).click();
  await expect(columns(page).last().getByText("Overdue invoice")).toBeVisible();
});

test("planning with AI shows an error when the model is unavailable", async ({ page }) => {
  await register(page);
  const nav = page.getByRole("navigation", { name: "Boards" });
  await nav.getByRole("button", { name: /plan with ai/i }).click();
  await nav.getByLabel("Goal").fill("Run a marathon in spring");
  await nav.getByRole("button", { name: "Plan board" }).click();
  await expect(nav.getByText("Could not plan the board. Try again.")).toBeVisible();
  await expect(nav.getByLabel("Goal")).toHaveValue("Run a marathon in spring");
});
