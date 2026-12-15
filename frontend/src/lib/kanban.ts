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
