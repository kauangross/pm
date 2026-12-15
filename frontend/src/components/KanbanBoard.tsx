"use client";

import { useEffect, useState } from "react";
import clsx from "clsx";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  closestCorners,
  pointerWithin,
  rectIntersection,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { ChatSidebar } from "@/components/ChatSidebar";
import { KanbanColumn } from "@/components/KanbanColumn";
import { KanbanCardPreview } from "@/components/KanbanCardPreview";
import { AssistantOrb, BrandMark, secondaryButtonClass } from "@/components/styles";
import * as api from "@/lib/api";
import { moveCard, type BoardData } from "@/lib/kanban";

const collisionDetection: CollisionDetection = (args) => {
  if (!args.pointerCoordinates) {
    return rectIntersection(args);
  }
  const underPointer = pointerWithin(args);
  return underPointer.length > 0 ? underPointer : closestCorners(args);
};

type KanbanBoardProps = {
  onLogout: () => void;
};

export const KanbanBoard = ({ onLogout }: KanbanBoardProps) => {
  const [board, setBoard] = useState<BoardData | null>(null);
  const [activeCardId, setActiveCardId] = useState<string | null>(null);
  const [chatOpen, setChatOpen] = useState(true);
  const [saveFailed, setSaveFailed] = useState(false);
  const [reloads, setReloads] = useState(0);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  useEffect(() => {
    api.getBoard().then(setBoard);
  }, []);

  const save = async (change: Promise<BoardData>) => {
    setSaveFailed(false);
    try {
      setBoard(await change);
    } catch {
      setSaveFailed(true);
      setReloads((count) => count + 1);
      api.getBoard().then(setBoard, () => {});
    }
  };

  const handleDragStart = (event: DragStartEvent) => {
    setActiveCardId(event.active.id as string);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveCardId(null);

    if (!board || !over) {
      return;
    }

    const cardId = active.id as string;
    const columns = moveCard(board.columns, cardId, over.id as string);
    const target = columns.find((column) => column.cardIds.includes(cardId));
    if (columns === board.columns || !target) {
      return;
    }

    setBoard({ ...board, columns });
    save(api.moveCard(cardId, target.id, target.cardIds.indexOf(cardId)));
  };

  const activeCard = board && activeCardId ? board.cards[activeCardId] : null;

  return (
    <div className="flex h-screen flex-col">
      <header className="z-10 flex h-12 shrink-0 items-center justify-between border-b border-black/[0.06] bg-white/70 px-6 backdrop-blur-xl backdrop-saturate-150">
        <div className="flex items-center gap-2.5">
          <BrandMark className="h-5 w-5" />
          <h1 className="text-sm font-semibold tracking-tight">Kanban Studio</h1>
        </div>
        <div className="flex items-center gap-1">
          {saveFailed && (
            <p
              role="alert"
              className="mr-2 animate-pop rounded-full bg-danger/10 px-3 py-1 text-xs font-medium text-danger"
            >
              Could not save your change.
            </p>
          )}
          <button
            type="button"
            onClick={() => setChatOpen(!chatOpen)}
            aria-expanded={chatOpen}
            className={clsx(
              secondaryButtonClass,
              "flex items-center gap-2",
              chatOpen && "bg-black/5"
            )}
          >
            <AssistantOrb />
            {chatOpen ? "Hide chat" : "AI chat"}
          </button>
          <button type="button" onClick={onLogout} className={secondaryButtonClass}>
            Log out
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <main className="flex min-w-0 flex-1 flex-col overflow-auto px-6 pb-8 pt-10">
          <div className="mb-8 animate-rise">
            <h2 className="text-4xl font-semibold tracking-tight">Board</h2>
            <p className="mt-2 text-lg text-muted">
              Drag cards between columns, or ask the assistant.
            </p>
          </div>
          {board && (
            <DndContext
              sensors={sensors}
              collisionDetection={collisionDetection}
              onDragStart={handleDragStart}
              onDragEnd={handleDragEnd}
            >
              <div key={reloads} className="grid flex-1 grid-cols-[repeat(5,minmax(200px,1fr))] gap-4">
                {board.columns.map((column, index) => (
                  <KanbanColumn
                    key={column.id}
                    index={index}
                    column={column}
                    cards={column.cardIds.map((cardId) => board.cards[cardId])}
                    onRename={(columnId, title) => save(api.renameColumn(columnId, title))}
                    onAddCard={(columnId, title, details) => save(api.createCard(columnId, title, details))}
                    onEditCard={(cardId, title, details) => save(api.updateCard(cardId, title, details))}
                    onDeleteCard={(cardId) => save(api.deleteCard(cardId))}
                  />
                ))}
              </div>
              <DragOverlay>
                {activeCard ? <KanbanCardPreview card={activeCard} /> : null}
              </DragOverlay>
            </DndContext>
          )}
        </main>
        <ChatSidebar open={chatOpen} onBoardChange={setBoard} />
      </div>
    </div>
  );
};
