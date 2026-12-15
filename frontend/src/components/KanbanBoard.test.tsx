import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { KanbanBoard } from "@/components/KanbanBoard";
import type { BoardData } from "@/lib/kanban";
import { mockBoardResponses, sentRequests, testBoard } from "@/test/api";

const renderBoard = async (...responses: BoardData[]) => {
  const fetchMock = mockBoardResponses(testBoard, ...responses);
  render(<KanbanBoard boardId="board-1" onRename={() => {}} />);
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
      { title: "Ideas" },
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
      cards: { ...testBoard.cards, "card-3": { id: "card-3", title: "New card", details: "Notes" } },
    };
    const fetchMock = await renderBoard(withCard);

    await userEvent.click(within(column("col-2")).getByRole("button", { name: /add a card/i }));
    await userEvent.type(within(column("col-2")).getByPlaceholderText(/card title/i), "New card");
    await userEvent.type(within(column("col-2")).getByPlaceholderText(/details/i), "Notes");
    await userEvent.click(within(column("col-2")).getByRole("button", { name: /add card/i }));

    expect(sentRequests(fetchMock).at(-1)).toEqual([
      "POST",
      "/api/cards",
      { column_id: "col-2", title: "New card", details: "Notes" },
    ]);
    expect(await within(column("col-2")).findByText("New card")).toBeInTheDocument();
  });

  it("edits a card", async () => {
    const edited = {
      ...testBoard,
      cards: {
        ...testBoard.cards,
        "card-1": { id: "card-1", title: "Updated title", details: "Updated details" },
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
      { title: "Updated title", details: "Updated details" },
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

  it("shows an error and reloads the board when a change fails", async () => {
    const fetchMock = mockBoardResponses(testBoard);
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 500 }));
    fetchMock.mockResolvedValueOnce(Response.json(testBoard));
    render(<KanbanBoard boardId="board-1" onRename={() => {}} />);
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
    render(<KanbanBoard boardId="board-1" onRename={() => {}} />);
    await screen.findByText("Align roadmap");

    const input = within(column("col-1")).getByLabelText("Column title");
    await userEvent.clear(input);
    await userEvent.type(input, "Ideas");
    await userEvent.tab();

    expect(await screen.findByRole("alert")).toHaveTextContent(/could not save/i);
    expect(within(column("col-1")).getByLabelText("Column title")).toHaveValue("Backlog");
  });
});
