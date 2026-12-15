import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { KanbanBoard } from "@/components/KanbanBoard";
import { toISODate, type BoardData } from "@/lib/kanban";
import { mockBoardResponses, sentRequests, testBoard } from "@/test/api";

const renderBoard = async (...responses: BoardData[]) => {
  const fetchMock = mockBoardResponses(testBoard, ...responses);
  render(<KanbanBoard boardId="board-1" onRename={async () => true} />);
  await screen.findByText("Align roadmap");
  return fetchMock;
};

const column = (id: string) => screen.getByTestId(`column-${id}`);
const card = (id: string) => screen.getByTestId(`card-${id}`);

describe("KanbanBoard", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("renders the board from the API", async () => {
    await renderBoard();
    expect(screen.getAllByTestId(/^column-/)).toHaveLength(2);
    expect(within(column("col-1")).getByText("Gather signals")).toBeInTheDocument();
  });

  it("renames a column with one request when the input loses focus", async () => {
    const renamed = {
      ...testBoard,
      columns: [{ ...testBoard.columns[0], title: "Ideas" }, testBoard.columns[1]],
    };
    const fetchMock = await renderBoard(renamed);
    const input = within(column("col-1")).getByLabelText("Column title");

    await userEvent.clear(input);
    await userEvent.type(input, "Ideas");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await userEvent.tab();
    expect(sentRequests(fetchMock).at(-1)).toEqual([
      "PATCH",
      "/api/columns/col-1",
      { title: "Ideas", wip_limit: null },
    ]);
    expect(input).toHaveValue("Ideas");
  });

  it("restores an empty column title without a request", async () => {
    const fetchMock = await renderBoard();
    const input = within(column("col-1")).getByLabelText("Column title");

    await userEvent.clear(input);
    await userEvent.tab();
    expect(input).toHaveValue("Backlog");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("adds a card", async () => {
    const withCard: BoardData = {
      ...testBoard,
      columns: [testBoard.columns[0], { ...testBoard.columns[1], cardIds: ["card-3"] }],
      cards: {
        ...testBoard.cards,
        "card-3": { id: "card-3", title: "New card", details: "Notes", priority: "high", dueDate: "2099-01-31" },
      },
    };
    const fetchMock = await renderBoard(withCard);

    await userEvent.click(within(column("col-2")).getByRole("button", { name: /add a card/i }));
    await userEvent.type(within(column("col-2")).getByPlaceholderText(/card title/i), "New card");
    await userEvent.type(within(column("col-2")).getByPlaceholderText(/details/i), "Notes");
    await userEvent.selectOptions(within(column("col-2")).getByLabelText("Priority"), "High");
    await userEvent.type(within(column("col-2")).getByLabelText("Due date"), "2099-01-31");
    await userEvent.click(within(column("col-2")).getByRole("button", { name: /add card/i }));

    expect(sentRequests(fetchMock).at(-1)).toEqual([
      "POST",
      "/api/cards",
      { column_id: "col-2", title: "New card", details: "Notes", priority: "high", due_date: "2099-01-31" },
    ]);
    expect(await within(column("col-2")).findByText("New card")).toBeInTheDocument();
    expect(within(card("card-3")).getByText("high")).toBeInTheDocument();
    expect(within(card("card-3")).getByText("Due Jan 31")).toBeInTheDocument();
  });

  it("edits a card", async () => {
    const edited = {
      ...testBoard,
      cards: {
        ...testBoard.cards,
        "card-1": { ...testBoard.cards["card-1"], title: "Updated title", details: "Updated details" },
      },
    };
    const fetchMock = await renderBoard(edited);

    await userEvent.click(within(card("card-1")).getByRole("button", { name: /edit/i }));
    const titleInput = within(card("card-1")).getByPlaceholderText(/card title/i);
    expect(titleInput).toHaveValue("Align roadmap");
    await userEvent.clear(titleInput);
    await userEvent.type(titleInput, "Updated title");
    const detailsInput = within(card("card-1")).getByPlaceholderText(/details/i);
    await userEvent.clear(detailsInput);
    await userEvent.type(detailsInput, "Updated details");
    await userEvent.click(within(card("card-1")).getByRole("button", { name: /save/i }));

    expect(sentRequests(fetchMock).at(-1)).toEqual([
      "PATCH",
      "/api/cards/card-1",
      { title: "Updated title", details: "Updated details", priority: "none", due_date: null },
    ]);
    expect(await within(card("card-1")).findByText("Updated title")).toBeInTheDocument();
  });

  it("cancels editing, and does not save an empty title", async () => {
    const fetchMock = await renderBoard();

    await userEvent.click(within(card("card-1")).getByRole("button", { name: /edit/i }));
    await userEvent.clear(within(card("card-1")).getByPlaceholderText(/card title/i));
    await userEvent.click(within(card("card-1")).getByRole("button", { name: /save/i }));
    expect(within(card("card-1")).getByPlaceholderText(/card title/i)).toBeInTheDocument();

    await userEvent.click(within(card("card-1")).getByRole("button", { name: /cancel/i }));
    expect(within(card("card-1")).getByText("Align roadmap")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("deletes a card", async () => {
    const withoutCard = {
      ...testBoard,
      columns: [{ ...testBoard.columns[0], cardIds: ["card-2"] }, testBoard.columns[1]],
      cards: { "card-2": testBoard.cards["card-2"] },
    };
    const fetchMock = await renderBoard(withoutCard);

    await userEvent.click(within(card("card-1")).getByRole("button", { name: /delete/i }));

    expect(sentRequests(fetchMock).at(-1)).toEqual(["DELETE", "/api/cards/card-1", undefined]);
    await screen.findByText("Gather signals");
    expect(screen.queryByText("Align roadmap")).not.toBeInTheDocument();
  });

  it("keeps a card's priority and due date when editing it", async () => {
    const planned = {
      ...testBoard,
      cards: { ...testBoard.cards, "card-1": { ...testBoard.cards["card-1"], priority: "low" as const, dueDate: "2099-03-01" } },
    };
    const fetchMock = mockBoardResponses(planned, planned);
    render(<KanbanBoard boardId="board-1" onRename={async () => true} />);
    await screen.findByText("Align roadmap");

    await userEvent.click(within(card("card-1")).getByRole("button", { name: /edit/i }));
    expect(within(card("card-1")).getByLabelText("Priority")).toHaveValue("low");
    expect(within(card("card-1")).getByLabelText("Due date")).toHaveValue("2099-03-01");
    await userEvent.click(within(card("card-1")).getByRole("button", { name: /save/i }));

    expect(sentRequests(fetchMock).at(-1)?.[2]).toMatchObject({ priority: "low", due_date: "2099-03-01" });
  });

  it.each([
    ["2020-01-15", "Overdue, Jan 15"],
    [toISODate(new Date()), "Due today"],
  ])("labels a card due %s as %s", async (dueDate, label) => {
    mockBoardResponses({
      ...testBoard,
      cards: { ...testBoard.cards, "card-2": { ...testBoard.cards["card-2"], dueDate } },
    });
    render(<KanbanBoard boardId="board-1" onRename={async () => true} />);
    expect(await within(await screen.findByTestId("card-card-2")).findByText(label)).toBeInTheDocument();
  });

  it("sets a WIP limit and warns when a column is over it", async () => {
    const limited = {
      ...testBoard,
      columns: [{ ...testBoard.columns[0], wipLimit: 1 }, testBoard.columns[1]],
    };
    const fetchMock = await renderBoard(limited, testBoard);
    expect(within(column("col-1")).queryByText("Over the WIP limit")).not.toBeInTheDocument();

    await userEvent.click(within(column("col-1")).getByRole("button", { name: "2 cards, set WIP limit" }));
    await userEvent.type(within(column("col-1")).getByLabelText("WIP limit"), "1{Enter}");

    expect(sentRequests(fetchMock).at(-1)).toEqual(["PATCH", "/api/columns/col-1", { title: "Backlog", wip_limit: 1 }]);
    expect(await within(column("col-1")).findByText("Over the WIP limit")).toBeInTheDocument();
    expect(within(column("col-1")).getByRole("button", { name: "2 cards of 1, set WIP limit" })).toHaveTextContent("2/1");

    await userEvent.click(within(column("col-1")).getByRole("button", { name: /set WIP limit/ }));
    await userEvent.clear(within(column("col-1")).getByLabelText("WIP limit"));
    await userEvent.tab();

    expect(sentRequests(fetchMock).at(-1)).toEqual(["PATCH", "/api/columns/col-1", { title: "Backlog", wip_limit: null }]);
    expect(await within(column("col-1")).findByRole("button", { name: "2 cards, set WIP limit" })).toHaveTextContent("2");
  });

  it.each(["0", "100", "2.5"])("does not save a WIP limit of %s", async (value) => {
    const fetchMock = await renderBoard();

    await userEvent.click(within(column("col-1")).getByRole("button", { name: /set WIP limit/ }));
    await userEvent.type(within(column("col-1")).getByLabelText("WIP limit"), `${value}{Enter}`);

    expect(within(column("col-1")).queryByLabelText("WIP limit")).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("leaves the WIP limit unchanged on Escape or the same value", async () => {
    const fetchMock = await renderBoard();

    await userEvent.click(within(column("col-1")).getByRole("button", { name: /set WIP limit/ }));
    await userEvent.type(within(column("col-1")).getByLabelText("WIP limit"), "3{Escape}");
    expect(within(column("col-1")).queryByLabelText("WIP limit")).not.toBeInTheDocument();

    await userEvent.click(within(column("col-1")).getByRole("button", { name: /set WIP limit/ }));
    await userEvent.tab();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("shows an error and reloads the board when a change fails", async () => {
    const fetchMock = mockBoardResponses(testBoard);
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 500 }));
    fetchMock.mockResolvedValueOnce(Response.json(testBoard));
    render(<KanbanBoard boardId="board-1" onRename={async () => true} />);
    await screen.findByText("Align roadmap");

    await userEvent.click(within(card("card-1")).getByRole("button", { name: /delete/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/could not save/i);
    expect(sentRequests(fetchMock).at(-1)).toEqual(["GET", "/api/boards/board-1", undefined]);
    expect(within(column("col-1")).getByText("Align roadmap")).toBeInTheDocument();
  });

  it("puts back the saved column title when a rename fails", async () => {
    const fetchMock = mockBoardResponses(testBoard);
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 500 }));
    fetchMock.mockResolvedValueOnce(Response.json(testBoard));
    render(<KanbanBoard boardId="board-1" onRename={async () => true} />);
    await screen.findByText("Align roadmap");

    const input = within(column("col-1")).getByLabelText("Column title");
    await userEvent.clear(input);
    await userEvent.type(input, "Ideas");
    await userEvent.tab();

    expect(await screen.findByRole("alert")).toHaveTextContent(/could not save/i);
    expect(within(column("col-1")).getByLabelText("Column title")).toHaveValue("Backlog");
  });
});
