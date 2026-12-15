import { useEffect, useState } from "react";
import { CardBadges } from "@/components/CardBadges";
import { Icon, icons } from "@/components/styles";
import * as api from "@/lib/api";
import { focusGroups, toISODate, type FocusCard } from "@/lib/kanban";

type FocusViewProps = {
  onOpenBoard: (boardId: string) => void;
};

export const FocusView = ({ onOpenBoard }: FocusViewProps) => {
  const [cards, setCards] = useState<FocusCard[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    api.getFocus().then(setCards);
  }, []);

  const complete = async (card: FocusCard) => {
    setFailed(false);
    try {
      await api.moveCard(card.id, card.doneColumnId, 0);
      setCards((current) => current!.filter((item) => item.id !== card.id));
    } catch {
      setFailed(true);
    }
  };

  return (
    <main className="min-w-0 flex-1 overflow-auto px-6 pb-8 pt-8">
      <div className="mx-auto max-w-2xl">
        <div className="mb-8 flex animate-rise items-start justify-between gap-4">
          <div>
            <h2 className="text-4xl font-semibold tracking-tight">Focus</h2>
            <p className="mt-1 text-lg text-muted">What needs you next, across all your boards.</p>
          </div>
          {failed && (
            <p role="alert" className="mt-3 animate-pop rounded-full bg-danger/10 px-3 py-1 text-xs font-medium text-danger">
              Could not update the card.
            </p>
          )}
        </div>
        {cards?.length === 0 && (
          <div className="animate-rise rounded-3xl bg-black/[0.025] px-6 py-14 text-center">
            <p className="text-lg font-semibold tracking-tight">Nothing urgent</p>
            <p className="mt-1 text-sm text-muted">
              Cards with a due date or high priority show up here until they are done.
            </p>
          </div>
        )}
        {cards &&
          focusGroups(cards, toISODate(new Date())).map((group, index) => (
            <section
              key={group.title}
              aria-label={group.title}
              style={{ animationDelay: `${80 + index * 70}ms` }}
              className="mb-8 animate-rise"
            >
              <h3 className="mb-3 flex items-center gap-2 px-1 text-[15px] font-semibold tracking-tight">
                {group.title}
                <span className="rounded-full bg-black/[0.05] px-2 py-0.5 text-xs font-medium text-muted">
                  {group.cards.length}
                </span>
              </h3>
              <ul className="space-y-2.5">
                {group.cards.map((card) => (
                  <li
                    key={card.id}
                    className="flex items-start gap-3 rounded-2xl bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_4px_14px_rgba(0,0,0,0.04)]"
                  >
                    <button
                      type="button"
                      onClick={() => complete(card)}
                      aria-label={`Mark ${card.title} done`}
                      className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-line text-transparent transition hover:border-primary hover:text-primary"
                    >
                      <Icon path={icons.check} className="h-3 w-3" />
                    </button>
                    <div className="min-w-0 flex-1">
                      <h4 className="text-sm font-semibold tracking-tight text-ink">{card.title}</h4>
                      {card.details && <p className="mt-1 text-[13px] leading-5 text-muted">{card.details}</p>}
                      <CardBadges card={card} />
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenBoard(card.boardId)}
                      className="shrink-0 rounded-full px-2.5 py-1 text-xs text-muted transition hover:bg-black/5 hover:text-primary"
                    >
                      {card.boardTitle} · {card.columnTitle}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
      </div>
    </main>
  );
};
