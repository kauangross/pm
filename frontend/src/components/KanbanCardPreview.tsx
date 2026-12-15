import { CardBadges } from "@/components/CardBadges";
import type { Card } from "@/lib/kanban";

type KanbanCardPreviewProps = {
  card: Card;
};

export const KanbanCardPreview = ({ card }: KanbanCardPreviewProps) => (
  <article className="w-60 cursor-grabbing rounded-2xl bg-white p-4 shadow-[0_24px_60px_rgba(0,0,0,0.16)]">
    <h4 className="text-sm font-semibold tracking-tight text-ink">{card.title}</h4>
    {card.details && (
      <p className="mt-1.5 text-[13px] leading-5 text-muted">{card.details}</p>
    )}
    <CardBadges card={card} />
  </article>
);
