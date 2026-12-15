import { expect, test } from "@playwright/test";
import { signIn } from "./auth";

test("chat reply updates the board", async ({ page }) => {
  await signIn(page);
  await expect(page.getByTestId("column-col-1")).toBeVisible();

  // The e2e container has no API key: answer the chat with the real board plus one card
  await page.route("**/api/chat", async (route) => {
    const board = await (await page.request.get("/api/board")).json();
    board.columns[0].cardIds.push("card-999");
    board.cards["card-999"] = { id: "card-999", title: "Added by AI", details: "" };
    await route.fulfill({ json: { reply: "Added the card.", board } });
  });

  const chat = page.getByRole("complementary", { name: "AI chat" });
  await chat.getByLabel("Message").fill("Add a card called Added by AI");
  await chat.getByRole("button", { name: "Send" }).click();

  await expect(chat.getByText("Added the card.")).toBeVisible();
  await expect(page.getByTestId("column-col-1").getByText("Added by AI")).toBeVisible();
});
