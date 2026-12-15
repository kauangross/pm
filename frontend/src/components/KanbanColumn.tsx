import { useState } from "react";
import clsx from "clsx";
import { useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import type { Card, CardFields, Column } from "@/lib/kanban";
import { EditableTitle } from "@/components/EditableTitle";
import { KanbanCard } from "@/components/KanbanCard";
import { NewCardForm } from "@/components/NewCardForm";

type KanbanColumnProps = {
  index: number;
  column: Column;
  cards: Card[];
  onUpdate: (title: string, wipLimit: number | null) => void;
  onAddCard: (card: CardFields) => void;
  onEditCard: (cardId: string, card: CardFields) => void;
  onDeleteCard: (cardId: string) => void;
};

export const KanbanColumn = ({
  index,
  column,
  cards,
  onUpdate,
  onAddCard,
  onEditCard,
  onDeleteCard,
}: KanbanColumnProps) => {
  const { setNodeRef, isOver } = useDroppable({ id: column.id });
  const [editingLimit, setEditingLimit] = useState(false);
  const overLimit = column.wipLimit !== null && cards.length > column.wipLimit;

  const saveLimit = (input: HTMLInputElement) => {
    setEditingLimit(false);
    const wipLimit = input.value ? Number(input.value) : null;
    if (input.checkValidity() && wipLimit !== column.wipLimit) {
      onUpdate(column.title, wipLimit);
    }
  };

  return (
    <section
      ref={setNodeRef}
      style={{ animationDelay: `${120 + index * 70}ms` }}
      className={clsx(
        "flex animate-rise flex-col rounded-3xl p-2 transition-colors duration-300",
        isOver ? "bg-primary/[0.06] ring-1 ring-primary/25" : "bg-black/[0.025]",
        overLimit && !isOver && "ring-1 ring-danger/25"
      )}
      data-testid={`column-${column.id}`}
    >
      <div className="flex items-center gap-2 px-1 pb-3 pt-1.5">
        <EditableTitle
          value={column.title}
          label="Column title"
          onSave={(title) => onUpdate(title, column.wipLimit)}
          className="flex-1 text-[15px] font-semibold"
        />
        {editingLimit ? (
          <input
            type="number"
            min={1}
            max={99}
            defaultValue={column.wipLimit ?? ""}
            placeholder="None"
            aria-label="WIP limit"
            onBlur={(event) => saveLimit(event.target)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.currentTarget.blur();
              } else if (event.key === "Escape") {
                setEditingLimit(false);
              }
            }}
            className="w-16 rounded-lg bg-white px-2 py-0.5 text-xs outline-none ring-4 ring-primary/15"
            autoFocus
          />
        ) : (
          <button
            type="button"
            onClick={() => setEditingLimit(true)}
            title="Set a WIP limit"
            aria-label={`${cards.length} cards${column.wipLimit ? ` of ${column.wipLimit}` : ""}, set WIP limit`}
            className={clsx(
              "min-w-6 rounded-full px-2 py-0.5 text-center text-xs font-medium transition hover:ring-2 hover:ring-primary/20",
              overLimit ? "bg-danger/10 text-danger" : "bg-black/[0.05] text-muted"
            )}
          >
            {column.wipLimit ? `${cards.length}/${column.wipLimit}` : cards.length}
          </button>
        )}
      </div>
      {overLimit && (
        <p className="-mt-1.5 px-3 pb-2.5 text-xs font-medium text-danger">Over the WIP limit</p>
      )}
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
        onAdd={onAddCard}
      />
    </section>
  );
};
