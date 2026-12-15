import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FocusView } from "@/components/FocusView";
import { toISODate, type FocusCard } from "@/lib/kanban";
import { mockBoardResponses, sentRequests, testBoard } from "@/test/api";

const inDays = (days: number) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return toISODate(date);
};

const item = (
  id: string,
  title: string,
  dueDate: string | null,
  boardTitle = "Roadmap",
  priority: FocusCard["priority"] = "high"
): FocusCard => ({
  id,
  title,
  details: "",
  priority,
  dueDate,
  boardId: boardTitle === "Roadmap" ? "board-1" : "board-2",
  boardTitle,
  columnTitle: "Backlog",
  doneColumnId: "col-5",
});

const focus = [
  item("card-1", "Renew domain", "2020-03-01"),
  item("card-2", "Write post", toISODate(new Date()), "Blog"),
  item("card-3", "Plan Q1", "2099-01-20"),
  item("card-4", "Fix login", null),
  item("card-5", "Book flights", inDays(3), "Roadmap", "medium"),
  item("card-6", "Pack bags", "2099-02-01", "Roadmap", "low"),
];

const section = (name: string) => screen.getByRole("region", { name });

describe("FocusView", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("groups urgent cards from all boards", async () => {
    mockBoardResponses(focus);
    render(<FocusView onOpenBoard={() => {}} />);

    expect(await within(await screen.findByRole("region", { name: "Overdue" })).findByText("Renew domain")).toBeInTheDocument();
    expect(within(section("Today")).getByText("Write post")).toBeInTheDocument();
    expect(within(section("Today")).getByRole("button", { name: "Blog · Backlog" })).toBeInTheDocument();
    expect(within(section("Next 7 days")).getByText("Book flights")).toBeInTheDocument();
    expect(within(section("High priority")).getByText("Plan Q1")).toBeInTheDocument();
    expect(within(section("High priority")).getByText("Fix login")).toBeInTheDocument();
    expect(screen.queryByText("Pack bags")).not.toBeInTheDocument();
  });

  it("marks a card done by moving it to its board's last column", async () => {
    const fetchMock = mockBoardResponses(focus, testBoard);
    render(<FocusView onOpenBoard={() => {}} />);

    await userEvent.click(await screen.findByRole("button", { name: "Mark Renew domain done" }));

    expect(sentRequests(fetchMock).at(-1)).toEqual(["POST", "/api/cards/card-1/move", { column_id: "col-5", position: 0 }]);
    expect(screen.queryByText("Renew domain")).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Overdue" })).not.toBeInTheDocument();
  });

  it("keeps the card and shows an error when marking it done fails", async () => {
    const fetchMock = mockBoardResponses(focus);
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 500 }));
    render(<FocusView onOpenBoard={() => {}} />);

    await userEvent.click(await screen.findByRole("button", { name: "Mark Renew domain done" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Could not update the card.");
    expect(screen.getByText("Renew domain")).toBeInTheDocument();
  });

  it("opens the card's board", async () => {
    mockBoardResponses(focus);
    const onOpenBoard = vi.fn();
    render(<FocusView onOpenBoard={onOpenBoard} />);

    await userEvent.click(await screen.findByRole("button", { name: "Blog · Backlog" }));
    expect(onOpenBoard).toHaveBeenCalledWith("board-2");
  });

  it("says when nothing is urgent", async () => {
    mockBoardResponses([item("card-6", "Pack bags", "2099-02-01", "Roadmap", "low")]);
    render(<FocusView onOpenBoard={() => {}} />);
    expect(await screen.findByText("Nothing urgent")).toBeInTheDocument();
  });
});
