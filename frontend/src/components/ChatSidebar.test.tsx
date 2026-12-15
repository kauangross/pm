import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { KanbanBoard } from "@/components/KanbanBoard";
import type { BoardData } from "@/lib/kanban";
import { mockBoardResponses, sentRequests, testBoard } from "@/test/api";

const movedBoard: BoardData = {
  ...testBoard,
  columns: [
    { ...testBoard.columns[0], cardIds: ["card-2"] },
    { ...testBoard.columns[1], cardIds: ["card-1"] },
  ],
};

const renderBoard = async () => {
  const fetchMock = mockBoardResponses(testBoard);
  render(<KanbanBoard onLogout={() => {}} />);
  await screen.findByText("Align roadmap");
  return fetchMock;
};

const chat = () => screen.getByRole("complementary", { name: "AI chat" });

const send = async (message: string) => {
  await userEvent.type(within(chat()).getByLabelText("Message"), message);
  await userEvent.click(within(chat()).getByRole("button", { name: "Send" }));
};

describe("ChatSidebar", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows the reply, updates the board and sends the history", async () => {
    const fetchMock = await renderBoard();
    fetchMock
      .mockResolvedValueOnce(Response.json({ reply: "Moved it to Done.", board: movedBoard }))
      .mockResolvedValueOnce(Response.json({ reply: "One card.", board: movedBoard }));

    await send("Move Align roadmap to Done");
    expect(await within(chat()).findByText("Moved it to Done.")).toBeInTheDocument();
    expect(within(screen.getByTestId("column-col-2")).getByText("Align roadmap")).toBeInTheDocument();
    expect(sentRequests(fetchMock).at(-1)).toEqual([
      "POST",
      "/api/chat",
      { message: "Move Align roadmap to Done", history: [] },
    ]);

    await send("How many cards are done?");
    await within(chat()).findByText("One card.");
    expect(sentRequests(fetchMock).at(-1)?.[2]).toEqual({
      message: "How many cards are done?",
      history: [
        { role: "user", content: "Move Align roadmap to Done" },
        { role: "assistant", content: "Moved it to Done." },
      ],
    });

    // Hiding the chat keeps the conversation
    await userEvent.click(screen.getByRole("button", { name: "Hide chat" }));
    expect(screen.queryByRole("complementary", { name: "AI chat" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "AI chat" }));
    expect(within(chat()).getByText("One card.")).toBeInTheDocument();
  });

  it("shows an error and gives the message back when the request fails", async () => {
    const fetchMock = await renderBoard();
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 502 }))
      .mockResolvedValueOnce(Response.json({ reply: "Done.", board: testBoard }));

    await send("Delete everything");
    expect(await within(chat()).findByRole("alert")).toHaveTextContent(/went wrong/i);
    expect(within(chat()).getByLabelText("Message")).toHaveValue("Delete everything");
    expect(within(chat()).queryByText("Delete everything")).not.toBeInTheDocument();

    // Retrying sends the message without the failed attempt in the history
    await userEvent.click(within(chat()).getByRole("button", { name: "Send" }));
    await within(chat()).findByText("Done.");
    expect(sentRequests(fetchMock).at(-1)?.[2]).toEqual({ message: "Delete everything", history: [] });
    expect(within(chat()).queryByRole("alert")).not.toBeInTheDocument();
  });
});
