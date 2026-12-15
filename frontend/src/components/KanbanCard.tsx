import { useCallback, useState } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import clsx from "clsx";
import type { Card, CardFields } from "@/lib/kanban";
import { CardBadges } from "@/components/CardBadges";
import { CardForm } from "@/components/CardForm";
import { Icon, icons } from "@/components/styles";

type KanbanCardProps = {
  card: Card;
  onEdit: (cardId: string, card: CardFields) => void;
  onDelete: (cardId: string) => void;
};

const iconButtonClass =
  "rounded-full p-1.5 text-muted transition hover:bg-black/5 hover:text-ink";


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
          initial={card}
          submitLabel="Save"
          onSubmit={(fields) => {
            onEdit(card.id, fields);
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
          <CardBadges card={card} />
          <div className="absolute right-2 top-2 flex rounded-full bg-white opacity-0 transition duration-200 group-hover:opacity-100 focus-within:opacity-100">
            <button
              type="button"
              onClick={() => setIsEditing(true)}
              className={iconButtonClass}
              aria-label={`Edit ${card.title}`}
            >
              <Icon path={icons.pencil} />
            </button>
            <button
              type="button"
              onClick={() => onDelete(card.id)}
              className={`${iconButtonClass} hover:text-danger`}
              aria-label={`Delete ${card.title}`}
            >
              <Icon path={icons.trash} />
            </button>
          </div>
        </>
      )}
    </article>
  );
};
