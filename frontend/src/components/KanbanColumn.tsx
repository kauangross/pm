import clsx from "clsx";
import { useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import type { Card, Column } from "@/lib/kanban";
import { EditableTitle } from "@/components/EditableTitle";
import { KanbanCard } from "@/components/KanbanCard";
import { NewCardForm } from "@/components/NewCardForm";

type KanbanColumnProps = {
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
        <EditableTitle
          value={column.title}
          label="Column title"
          onSave={(title) => onRename(column.id, title)}
          className="flex-1 text-[15px] font-semibold"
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
