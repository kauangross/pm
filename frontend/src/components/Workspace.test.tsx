import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Workspace } from "@/components/Workspace";
import type { BoardData } from "@/lib/kanban";
import { mockBoardResponses, sentRequests, summaryOf, testBoard } from "@/test/api";

const sideBoard: BoardData = {
  id: "board-2",
  title: "Side project",
  columns: [{ id: "col-9", title: "Ideas", wipLimit: null, cardIds: [] }],
  cards: {},
};

const renderWorkspace = async (...boards: BoardData[]) => {
  const fetchMock = mockBoardResponses(boards.map(summaryOf), boards[0]);
  render(<Workspace username="user" onLogout={() => {}} />);
  await screen.findByText("Align roadmap");
  return fetchMock;
};

const nav = () => screen.getByRole("navigation", { name: "Boards" });

describe("Workspace", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("lists the boards and opens the first one", async () => {
    await renderWorkspace(testBoard, sideBoard);
    expect(within(nav()).getByRole("button", { name: "Roadmap" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByLabelText("Board title")).toHaveValue("Roadmap");
    expect(screen.getByText("user")).toBeInTheDocument();
  });

  it("switches to another board", async () => {
    const fetchMock = await renderWorkspace(testBoard, sideBoard);
    fetchMock.mockResolvedValueOnce(Response.json(sideBoard));

    await userEvent.click(within(nav()).getByRole("button", { name: "Side project" }));

    expect(await screen.findByTestId("column-col-9")).toBeInTheDocument();
    expect(sentRequests(fetchMock).at(-1)).toEqual(["GET", "/api/boards/board-2", undefined]);
    expect(within(nav()).getByRole("button", { name: "Side project" })).toHaveAttribute("aria-current", "page");
  });

  it("creates a board and opens it", async () => {
    const fetchMock = await renderWorkspace(testBoard);
    fetchMock
      .mockResolvedValueOnce(Response.json([summaryOf(testBoard), summaryOf(sideBoard)]))
      .mockResolvedValueOnce(Response.json(sideBoard));

    await userEvent.click(within(nav()).getByRole("button", { name: /new board/i }));
    await userEvent.type(within(nav()).getByLabelText("Board name"), "Side project{Enter}");

    expect(await screen.findByTestId("column-col-9")).toBeInTheDocument();
    expect(sentRequests(fetchMock).at(-2)).toEqual(["POST", "/api/boards", { title: "Side project" }]);
    expect(screen.getByLabelText("Board title")).toHaveValue("Side project");
  });

  it("cancels a new board with Escape", async () => {
    const fetchMock = await renderWorkspace(testBoard);
    await userEvent.click(within(nav()).getByRole("button", { name: /new board/i }));
    await userEvent.keyboard("{Escape}");
    expect(within(nav()).queryByLabelText("Board name")).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("renames the board from its title", async () => {
    const fetchMock = await renderWorkspace(testBoard);
    fetchMock.mockResolvedValueOnce(Response.json([{ id: "board-1", title: "Q3 roadmap" }]));

    const title = screen.getByLabelText("Board title");
    await userEvent.clear(title);
    await userEvent.type(title, "Q3 roadmap");
    await userEvent.tab();

    expect(sentRequests(fetchMock).at(-1)).toEqual(["PATCH", "/api/boards/board-1", { title: "Q3 roadmap" }]);
    expect(await within(nav()).findByRole("button", { name: "Q3 roadmap" })).toBeInTheDocument();
  });

  it("puts back the saved board title when renaming fails", async () => {
    const fetchMock = await renderWorkspace(testBoard);
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 500 }));

    const title = screen.getByLabelText("Board title");
    await userEvent.clear(title);
    await userEvent.type(title, "Lost title");
    await userEvent.tab();

    expect(await within(nav()).findByRole("alert")).toHaveTextContent("Could not update your boards.");
    expect(screen.getByLabelText("Board title")).toHaveValue("Roadmap");
    expect(within(nav()).getByRole("button", { name: "Roadmap" })).toBeInTheDocument();
  });

  it("deletes a board after confirming, and keeps it when cancelled", async () => {
    const fetchMock = await renderWorkspace(testBoard, sideBoard);
    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    fetchMock.mockResolvedValueOnce(Response.json([summaryOf(testBoard)]));

    await userEvent.click(within(nav()).getByRole("button", { name: "Delete Side project" }));
    expect(fetchMock).toHaveBeenCalledTimes(2);

    await userEvent.click(within(nav()).getByRole("button", { name: "Delete Side project" }));
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(sentRequests(fetchMock).at(-1)).toEqual(["DELETE", "/api/boards/board-2", undefined]);
    await waitFor(() => expect(within(nav()).queryByRole("button", { name: "Side project" })).not.toBeInTheDocument());
    expect(within(nav()).queryByRole("button", { name: /^delete/i })).not.toBeInTheDocument();
  });

  it("opens the first board after deleting the open one", async () => {
    const fetchMock = await renderWorkspace(testBoard, sideBoard);
    vi.spyOn(window, "confirm").mockReturnValue(true);
    fetchMock
      .mockResolvedValueOnce(Response.json([summaryOf(sideBoard)]))
      .mockResolvedValueOnce(Response.json(sideBoard));

    await userEvent.click(within(nav()).getByRole("button", { name: "Delete Roadmap" }));

    expect(await screen.findByTestId("column-col-9")).toBeInTheDocument();
  });

  it("opens Focus and goes back to a board from it", async () => {
    const fetchMock = await renderWorkspace(testBoard, sideBoard);
    fetchMock
      .mockResolvedValueOnce(
        Response.json([{ ...sideBoard, ...testBoard.cards["card-1"], priority: "high", boardId: "board-2", boardTitle: "Side project", columnTitle: "Ideas", doneColumnId: "col-9" }])
      )
      .mockResolvedValueOnce(Response.json(sideBoard));

    await userEvent.click(within(nav()).getByRole("button", { name: "Focus" }));
    expect(within(nav()).getByRole("button", { name: "Focus" })).toHaveAttribute("aria-current", "page");
    expect(within(nav()).getByRole("button", { name: "Roadmap" })).not.toHaveAttribute("aria-current");

    await userEvent.click(await screen.findByRole("button", { name: "Side project · Ideas" }));
    expect(await screen.findByTestId("column-col-9")).toBeInTheDocument();
    expect(within(nav()).getByRole("button", { name: "Side project" })).toHaveAttribute("aria-current", "page");
  });

  it("plans a board from a goal with AI and opens it", async () => {
    const fetchMock = await renderWorkspace(testBoard);
    let answer: (response: Response) => void = () => {};
    fetchMock
      .mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))
      .mockResolvedValueOnce(Response.json(sideBoard));

    await userEvent.click(within(nav()).getByRole("button", { name: /plan with ai/i }));
    await userEvent.type(within(nav()).getByLabelText("Goal"), "Ship a side project in a month");
    await userEvent.click(within(nav()).getByRole("button", { name: "Plan board" }));

    expect(within(nav()).getByRole("button", { name: "Planning..." })).toBeDisabled();
    expect(within(nav()).getByLabelText("Goal")).toBeDisabled();
    answer(Response.json([summaryOf(testBoard), summaryOf(sideBoard)]));

    expect(await screen.findByTestId("column-col-9")).toBeInTheDocument();
    expect(sentRequests(fetchMock).at(-2)).toEqual(["POST", "/api/boards/plan", { goal: "Ship a side project in a month" }]);
    expect(within(nav()).queryByLabelText("Goal")).not.toBeInTheDocument();
  });

  it("keeps the goal and shows an error when planning fails", async () => {
    const fetchMock = await renderWorkspace(testBoard);
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 502 }));

    await userEvent.click(within(nav()).getByRole("button", { name: /plan with ai/i }));
    await userEvent.type(within(nav()).getByLabelText("Goal"), "Learn Spanish");
    await userEvent.click(within(nav()).getByRole("button", { name: "Plan board" }));

    expect(await within(nav()).findByRole("alert")).toHaveTextContent("Could not plan the board. Try again.");
    expect(within(nav()).getByLabelText("Goal")).toHaveValue("Learn Spanish");

    await userEvent.click(within(nav()).getByRole("button", { name: "Cancel" }));
    expect(within(nav()).queryByLabelText("Goal")).not.toBeInTheDocument();
  });

  it("shows an error when the boards cannot be updated", async () => {
    const fetchMock = await renderWorkspace(testBoard);
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 500 }));

    await userEvent.click(within(nav()).getByRole("button", { name: /new board/i }));
    await userEvent.type(within(nav()).getByLabelText("Board name"), "Broken{Enter}");

    expect(await within(nav()).findByRole("alert")).toHaveTextContent("Could not update your boards.");
    expect(within(nav()).getByLabelText("Board name")).toHaveValue("Broken");
  });
});
