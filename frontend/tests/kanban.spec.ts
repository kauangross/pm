import { expect, test, type Locator, type Page } from "@playwright/test";
import { signIn } from "./auth";

test.beforeEach(async ({ page }) => {
  await signIn(page);
});

const column = (page: Page, index: number) => page.getByTestId(`column-col-${index}`);

const addCard = async (target: Locator, title: string, details = "") => {
  await target.getByRole("button", { name: /add a card/i }).click();
  await target.getByPlaceholder("Card title").fill(title);
  await target.getByPlaceholder("Details").fill(details);
  await target.getByRole("button", { name: /add card/i }).click();
  await expect(target.getByText(title)).toBeVisible();
};

const moveSaved = (page: Page) => page.waitForResponse((response) => response.url().endsWith("/move"));

const drag = async (page: Page, source: Locator, target: Locator) => {
  const from = await source.boundingBox();
  const to = await target.boundingBox();
  if (!from || !to) {
    throw new Error("Unable to resolve drag coordinates.");
  }
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + 80, { steps: 12 });
  const saved = moveSaved(page);
  await page.mouse.up();
  await saved;
};

test("loads the kanban board", async ({ page }) => {
  await expect(page.getByRole("heading", { name: "Kanban Studio" })).toBeVisible();
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(5);
});

test("board changes persist after reload", async ({ page }) => {
  const first = column(page, 1);
  const second = column(page, 2);
  const last = column(page, 5);

  await addCard(first, "Keep me", "Original details");
  await addCard(first, "Throwaway");

  const keptId = await first.locator("article", { hasText: "Keep me" }).getAttribute("data-testid");
  const kept = page.getByTestId(keptId!);
  await kept.hover();
  await kept.getByRole("button", { name: /edit/i }).click();
  await kept.getByPlaceholder("Card title").fill("Edited card");
  await kept.getByPlaceholder("Details").fill("Edited details");
  await kept.getByRole("button", { name: /save/i }).click();
  await expect(first.getByText("Edited card")).toBeVisible();

  const deleted = first.locator("article", { hasText: "Throwaway" });
  await deleted.hover();
  await deleted.getByRole("button", { name: /delete/i }).click();
  await expect(first.getByText("Throwaway")).toHaveCount(0);

  await drag(page, first.locator("article", { hasText: "Edited card" }), second);
  await expect(second.getByText("Edited card")).toBeVisible();

  const title = last.getByLabel("Column title");
  await title.fill("Shipped");
  await title.press("Enter");
  await page.waitForResponse((response) => response.url().includes("/api/columns/"));

  await page.reload();
  await expect(second.getByText("Edited card")).toBeVisible();
  await expect(second.getByText("Edited details")).toBeVisible();
  await expect(first.getByText("Edited card")).toHaveCount(0);
  await expect(page.getByText("Throwaway")).toHaveCount(0);
  await expect(last.getByLabel("Column title")).toHaveValue("Shipped");
});

test("moves a card with the keyboard", async ({ page }) => {
  const source = column(page, 2);
  const target = column(page, 3);
  await addCard(source, "Keyboard card");

  const card = source.locator("article", { hasText: "Keyboard card" });
  const cardId = (await card.getAttribute("data-testid"))!.replace(/^card-/, "");
  const targetIds = await target
    .locator("article")
    .evaluateAll((cards) => cards.map((card) => card.getAttribute("data-testid")!.replace(/^card-/, "")));
  const overTarget = new RegExp(`over droppable area (${["col-3", ...targetIds].join("|")})\\.`);
  const announcement = page.getByRole("status");
  await card.focus();
  await page.keyboard.press("Space");
  await expect(announcement).toContainText(`over droppable area ${cardId}.`);
  await expect(async () => {
    await page.keyboard.press("ArrowRight");
    await expect(announcement).toHaveText(overTarget, { timeout: 1000 });
  }).toPass();
  const saved = moveSaved(page);
  await page.keyboard.press("Space");
  await saved;
  await expect(target.getByText("Keyboard card")).toBeVisible();

  await page.reload();
  await expect(target.getByText("Keyboard card")).toBeVisible();
});

test("Enter on a card's edit button opens the form instead of dragging", async ({ page }) => {
  const target = column(page, 2);
  await addCard(target, "Form by keyboard");

  const cardId = await target.locator("article", { hasText: "Form by keyboard" }).getAttribute("data-testid");
  const card = page.getByTestId(cardId!);
  await card.getByRole("button", { name: /^edit/i }).focus();
  await page.keyboard.press("Enter");
  await expect(card.getByPlaceholder("Card title")).toHaveValue("Form by keyboard");
});

test("a move that fails to save goes back and shows an error", async ({ page }) => {
  const source = column(page, 5);
  const target = column(page, 2);
  await addCard(source, "Move fails");
  await page.route("**/api/cards/*/move", (route) => route.fulfill({ status: 500 }));

  await drag(page, source.locator("article", { hasText: "Move fails" }), target);
  await expect(page.getByText("Could not save your change.")).toBeVisible();
  await expect(source.getByText("Move fails")).toBeVisible();
  await expect(target.getByText("Move fails")).toHaveCount(0);
});

test("moves a card into an empty column", async ({ page }) => {
  const source = column(page, 3);
  const emptyColumn = column(page, 4);
  await addCard(source, "Into empty column");
  await expect(emptyColumn.locator("article")).toHaveCount(0);

  await drag(page, source.locator("article", { hasText: "Into empty column" }), emptyColumn);
  await expect(emptyColumn.getByText("Into empty column")).toBeVisible();

  await page.reload();
  await expect(emptyColumn.getByText("Into empty column")).toBeVisible();
});

test("priority, due date and WIP limit persist after reload", async ({ page }) => {
  const target = column(page, 4);
  await target.getByRole("button", { name: /add a card/i }).click();
  await target.getByPlaceholder("Card title").fill("Planned card");
  await target.getByLabel("Priority").selectOption("high");
  await target.getByLabel("Due date").fill("2099-06-30");
  await target.getByRole("button", { name: /add card/i }).click();
  const card = target.locator("article", { hasText: "Planned card" });
  await expect(card.getByText("high")).toBeVisible();
  await expect(card.getByText("Due Jun 30")).toBeVisible();

  await target.getByRole("button", { name: /set WIP limit/ }).click();
  await target.getByLabel("WIP limit").fill("1");
  await target.getByLabel("WIP limit").press("Enter");
  await page.waitForResponse((response) => response.url().includes("/api/columns/"));

  await page.reload();
  await expect(card.getByText("Due Jun 30")).toBeVisible();
  await expect(target.getByRole("button", { name: /of 1, set WIP limit/ })).toBeVisible();
});
