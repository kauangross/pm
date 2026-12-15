import type { Card } from "@/lib/kanban";

type KanbanCardPreviewProps = {
  card: Card;
};

export const KanbanCardPreview = ({ card }: KanbanCardPreviewProps) => (
  <article className="w-60 rounded-md border border-line bg-white p-3 shadow-lg">
    <h4 className="text-sm font-medium text-navy">{card.title}</h4>
    {card.details && (
      <p className="mt-1 text-xs leading-5 text-navy/60">{card.details}</p>
    )}
  </article>
);
