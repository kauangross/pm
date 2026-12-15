export type Card = {
  id: string;
  title: string;
  details: string;
};

export type Column = {
  id: string;
  title: string;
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
