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
  "rounded p-1 text-muted transition hover:bg-surface hover:text-navy";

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
        "group relative rounded-md border border-line bg-white p-3 shadow-xs transition-colors hover:border-navy/20",
        isDragging && "opacity-40"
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
          <h4 className="pr-12 text-sm font-medium text-navy">{card.title}</h4>
          {card.details && (
            <p className="mt-1 text-xs leading-5 text-navy/60">{card.details}</p>
          )}
          <div className="absolute right-2 top-2 flex rounded-md bg-white opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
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
              className={iconButtonClass}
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
