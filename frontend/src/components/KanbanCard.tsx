import { useCallback, useState } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import clsx from "clsx";
import type { Card } from "@/lib/kanban";
import { CardForm } from "@/components/CardForm";

type KanbanCardProps = {
  card: Card;
  onEdit: (cardId: string, title: string, details: string) => void;
  onDelete: (cardId: string) => void;
};

const iconButtonClass =
  "rounded-full p-1.5 text-muted transition hover:bg-black/5 hover:text-ink";

const Icon = ({ path }: { path: string }) => (
  <svg
    viewBox="0 0 24 24"
    className="h-3.5 w-3.5"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={path} />
  </svg>
);

const pencilPath = "M17 3a2.8 2.8 0 0 1 4 4L7.5 20.5 2 22l1.5-5.5Z";
const trashPath = "M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6";

export const KanbanCard = ({ card, onEdit, onDelete }: KanbanCardProps) => {
  const [isEditing, setIsEditing] = useState(false);
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: card.id });

  // The card itself is the drag handle: without it, Enter or Space on the Edit and
  // Delete buttons would start a keyboard drag instead of pressing the button
  const setRef = useCallback(
    (node: HTMLElement | null) => {
      setNodeRef(node);
      setActivatorNodeRef(node);
    },
    [setNodeRef, setActivatorNodeRef]
  );

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <article
      ref={setRef}
      style={style}
      className={clsx(
        "group relative cursor-grab rounded-2xl bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_4px_14px_rgba(0,0,0,0.04)] transition-shadow duration-300 hover:shadow-[0_2px_4px_rgba(0,0,0,0.04),0_12px_32px_rgba(0,0,0,0.08)]",
        isEditing && "cursor-auto",
        isDragging && "opacity-30"
      )}
      {...(!isEditing && { ...attributes, ...listeners })}
      data-testid={`card-${card.id}`}
    >
      {isEditing ? (
        <CardForm
          initialTitle={card.title}
          initialDetails={card.details}
          submitLabel="Save"
          onSubmit={(title, details) => {
            onEdit(card.id, title, details);
            setIsEditing(false);
          }}
          onCancel={() => setIsEditing(false)}
        />
      ) : (
        <>
          <h4 className="pr-14 text-sm font-semibold tracking-tight text-ink">{card.title}</h4>
          {card.details && (
            <p className="mt-1.5 text-[13px] leading-5 text-muted">{card.details}</p>
          )}
          <div className="absolute right-2 top-2 flex rounded-full bg-white opacity-0 transition duration-200 group-hover:opacity-100 focus-within:opacity-100">
            <button
              type="button"
              onClick={() => setIsEditing(true)}
              className={iconButtonClass}
              aria-label={`Edit ${card.title}`}
            >
              <Icon path={pencilPath} />
            </button>
            <button
              type="button"
              onClick={() => onDelete(card.id)}
              className={`${iconButtonClass} hover:text-danger`}
              aria-label={`Delete ${card.title}`}
            >
              <Icon path={trashPath} />
            </button>
          </div>
        </>
      )}
    </article>
  );
};
