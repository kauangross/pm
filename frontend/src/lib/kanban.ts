export const PRIORITIES = ["none", "low", "medium", "high"] as const;

export type Priority = (typeof PRIORITIES)[number];

export type CardFields = {
  title: string;
  details: string;
  priority: Priority;
  dueDate: string | null;
};

export type Card = CardFields & {
  id: string;
};

export type Column = {
  id: string;
  title: string;
  wipLimit: number | null;
  cardIds: string[];
};

export type BoardSummary = {
  id: string;
  title: string;
};

export type BoardData = BoardSummary & {
  columns: Column[];
  cards: Record<string, Card>;
};

export const moveCard = (columns: Column[], activeId: string, overId: string): Column[] => {
  const from = columns.find((column) => column.cardIds.includes(activeId));
  const to = columns.find((column) => column.id === overId || column.cardIds.includes(overId));
  if (!from || !to || activeId === overId) {
    return columns;
  }

  const cardIds = to.cardIds.filter((id) => id !== activeId);
  const index = to.id === overId ? cardIds.length : to.cardIds.indexOf(overId);
  cardIds.splice(index, 0, activeId);

  return columns.map((column) => {
    if (column.id === to.id) {
      return { ...column, cardIds };
    }
    if (column.id === from.id) {
      return { ...column, cardIds: column.cardIds.filter((id) => id !== activeId) };
    }
    return column;
  });
};

export type DueStatus = "overdue" | "today" | "upcoming";

export const toISODate = (date: Date) =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, "0"))
    .join("-");

export const dueStatus = (dueDate: string, today: string): DueStatus =>
  dueDate < today ? "overdue" : dueDate === today ? "today" : "upcoming";

export type FocusCard = Card & {
  boardId: string;
  boardTitle: string;
  columnTitle: string;
  doneColumnId: string;
};

const addDays = (isoDate: string, days: number) => {
  const date = new Date(`${isoDate}T00:00`);
  date.setDate(date.getDate() + days);
  return toISODate(date);
};

export const focusGroups = (cards: FocusCard[], today: string) => {
  const weekEnd = addDays(today, 7);
  const groups = {
    overdue: { title: "Overdue", cards: [] as FocusCard[] },
    today: { title: "Today", cards: [] as FocusCard[] },
    week: { title: "Next 7 days", cards: [] as FocusCard[] },
    important: { title: "High priority", cards: [] as FocusCard[] },
  };
  for (const card of cards) {
    const status = card.dueDate ? dueStatus(card.dueDate, today) : null;
    if (status === "overdue" || status === "today") {
      groups[status].cards.push(card);
    } else if (status === "upcoming" && card.dueDate! <= weekEnd) {
      groups.week.cards.push(card);
    } else if (card.priority === "high") {
      groups.important.cards.push(card);
    }
  }
  return Object.values(groups).filter((group) => group.cards.length > 0);
};
