import { useState } from "react";
import clsx from "clsx";
import { useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import type { Card, Column } from "@/lib/kanban";
import { KanbanCard } from "@/components/KanbanCard";
import { NewCardForm } from "@/components/NewCardForm";

type KanbanColumnProps = {
  // Position on the board, to stagger the entrance animation
  index: number;
  column: Column;
  cards: Card[];
  onRename: (columnId: string, title: string) => void;
  onAddCard: (columnId: string, title: string, details: string) => void;
  onEditCard: (cardId: string, title: string, details: string) => void;
  onDeleteCard: (cardId: string) => void;
};

export const KanbanColumn = ({
  index,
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
      style={{ animationDelay: `${120 + index * 70}ms` }}
      className={clsx(
        "flex animate-rise flex-col rounded-3xl p-2 transition-colors duration-300",
        isOver ? "bg-primary/[0.06] ring-1 ring-primary/25" : "bg-black/[0.025]"
      )}
      data-testid={`column-${column.id}`}
    >
      <div className="flex items-center gap-2 px-1 pb-3 pt-1.5">
        <input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          onBlur={saveTitle}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.currentTarget.blur();
            }
          }}
          className="min-w-0 flex-1 rounded-lg bg-transparent px-2 py-1 text-[15px] font-semibold tracking-tight text-ink outline-none transition hover:bg-black/[0.04] focus:bg-white focus:ring-4 focus:ring-primary/15"
          aria-label="Column title"
        />
        <span className="min-w-6 rounded-full bg-black/[0.05] px-2 py-0.5 text-center text-xs font-medium text-muted">
          {cards.length}
        </span>
      </div>
      <div className="flex flex-col gap-2.5">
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
          <div className="flex items-center justify-center rounded-2xl border border-dashed border-black/10 py-10 text-xs text-muted">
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
