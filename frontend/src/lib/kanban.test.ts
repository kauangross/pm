import { dueStatus, focusGroups, moveCard, toISODate, type Column, type FocusCard, type Priority } from "@/lib/kanban";

describe("moveCard", () => {
  const baseColumns: Column[] = [
    { id: "col-a", title: "A", wipLimit: null, cardIds: ["card-1", "card-2"] },
    { id: "col-b", title: "B", wipLimit: null, cardIds: ["card-3"] },
  ];

  it("reorders cards in the same column", () => {
    const result = moveCard(baseColumns, "card-2", "card-1");
    expect(result[0].cardIds).toEqual(["card-2", "card-1"]);
  });

  it("moves a card down within its column", () => {
    const result = moveCard(baseColumns, "card-1", "card-2");
    expect(result[0].cardIds).toEqual(["card-2", "card-1"]);
  });

  it("leaves the board unchanged for unknown ids", () => {
    expect(moveCard(baseColumns, "card-9", "card-1")).toBe(baseColumns);
    expect(moveCard(baseColumns, "card-1", "card-9")).toBe(baseColumns);
  });

  it("moves cards to another column", () => {
    const result = moveCard(baseColumns, "card-2", "card-3");
    expect(result[0].cardIds).toEqual(["card-1"]);
    expect(result[1].cardIds).toEqual(["card-2", "card-3"]);
  });

  it("drops cards to the end of a column", () => {
    const result = moveCard(baseColumns, "card-1", "col-b");
    expect(result[0].cardIds).toEqual(["card-2"]);
    expect(result[1].cardIds).toEqual(["card-3", "card-1"]);
  });
});

describe("due dates", () => {
  it("formats a local date as YYYY-MM-DD", () => {
    expect(toISODate(new Date(2027, 0, 5, 23, 30))).toBe("2027-01-05");
  });

  it.each([
    ["2027-01-04", "overdue"],
    ["2027-01-05", "today"],
    ["2027-01-06", "upcoming"],
    ["2028-01-01", "upcoming"],
  ])("%s is %s on 2027-01-05", (dueDate, status) => {
    expect(dueStatus(dueDate, "2027-01-05")).toBe(status);
  });
});

describe("focusGroups", () => {
  const focusCard = (id: string, dueDate: string | null, priority: Priority = "high"): FocusCard => ({
    id,
    title: id,
    details: "",
    priority,
    dueDate,
    boardId: "board-1",
    boardTitle: "Board",
    columnTitle: "Backlog",
    doneColumnId: "col-5",
  });

  it("groups by urgency, keeps the order, and leaves out what is not urgent", () => {
    const cards = [
      focusCard("card-1", "2027-01-01", "low"),
      focusCard("card-2", "2027-01-05", "none"),
      focusCard("card-3", "2027-01-12", "medium"),
      focusCard("card-4", "2027-01-13", "medium"),
      focusCard("card-5", "2027-03-01"),
      focusCard("card-6", null),
      focusCard("card-7", "2027-01-04", "none"),
    ];
    const groups = focusGroups(cards, "2027-01-05");
    expect(groups.map((group) => [group.title, group.cards.map((card) => card.id)])).toEqual([
      ["Overdue", ["card-1", "card-7"]],
      ["Today", ["card-2"]],
      ["Next 7 days", ["card-3"]],
      ["High priority", ["card-5", "card-6"]],
    ]);
  });

  it("counts the next 7 days across a month end", () => {
    const groups = focusGroups([focusCard("card-1", "2027-02-04", "low")], "2027-01-28");
    expect(groups.map((group) => group.title)).toEqual(["Next 7 days"]);
  });
});
