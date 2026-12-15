import { useState } from "react";
import clsx from "clsx";
import { useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import type { Card, Column } from "@/lib/kanban";
import { KanbanCard } from "@/components/KanbanCard";
import { NewCardForm } from "@/components/NewCardForm";

type KanbanColumnProps = {
  column: Column;
  cards: Card[];
  onRename: (columnId: string, title: string) => void;
  onAddCard: (columnId: string, title: string, details: string) => void;
  onEditCard: (cardId: string, title: string, details: string) => void;
  onDeleteCard: (cardId: string) => void;
};

export const KanbanColumn = ({
  column,
  cards,
  onRename,
  onAddCard,
  onEditCard,
  onDeleteCard,
}: KanbanColumnProps) => {
  const { setNodeRef, isOver } = useDroppable({ id: column.id });
  const [title, setTitle] = useState(column.title);

  // Save on blur (Enter blurs); an empty title goes back to the saved one
  const saveTitle = () => {
    const trimmed = title.trim();
    if (!trimmed) {
      setTitle(column.title);
    } else if (trimmed !== column.title) {
      onRename(column.id, trimmed);
    }
  };

  return (
    <section
      ref={setNodeRef}
      className={clsx(
        "flex flex-col rounded-lg bg-surface p-2 transition",
        isOver && "ring-2 ring-accent/60"
      )}
      data-testid={`column-${column.id}`}
    >
      <div className="flex items-center gap-2 px-1 pb-2 pt-1">
        <input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          onBlur={saveTitle}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.currentTarget.blur();
            }
          }}
          className="min-w-0 flex-1 rounded-md bg-transparent px-1.5 py-1 text-sm font-semibold text-navy outline-none transition hover:bg-white focus:bg-white focus:ring-2 focus:ring-primary/15"
          aria-label="Column title"
        />
        <span className="px-1.5 text-xs font-medium text-muted">{cards.length}</span>
      </div>
      <div className="flex flex-col gap-2">
        <SortableContext items={column.cardIds} strategy={verticalListSortingStrategy}>
          {cards.map((card) => (
            <KanbanCard
              key={card.id}
              card={card}
              onEdit={onEditCard}
              onDelete={onDeleteCard}
            />
          ))}
        </SortableContext>
        {cards.length === 0 && (
          <div className="flex items-center justify-center rounded-md border border-dashed border-line py-8 text-xs text-muted">
            Drop a card here
          </div>
        )}
      </div>
      <NewCardForm
        onAdd={(title, details) => onAddCard(column.id, title, details)}
      />
    </section>
  );
};
