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
import { EditableTitle } from "@/components/EditableTitle";
import { KanbanColumn } from "@/components/KanbanColumn";
import { KanbanCardPreview } from "@/components/KanbanCardPreview";
import { AssistantOrb, secondaryButtonClass } from "@/components/styles";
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
  boardId: string;
  onRename: (title: string) => Promise<boolean>;
};

export const KanbanBoard = ({ boardId, onRename }: KanbanBoardProps) => {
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
    api.getBoard(boardId).then(setBoard);
  }, [boardId]);

  const save = async (change: Promise<BoardData>) => {
    setSaveFailed(false);
    try {
      setBoard(await change);
    } catch {
      setSaveFailed(true);
      setReloads((count) => count + 1);
      api.getBoard(boardId).then(setBoard, () => {});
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
    <div className="flex min-w-0 flex-1">
      <main className="flex min-w-0 flex-1 flex-col overflow-auto px-6 pb-8 pt-8">
        {board && (
          <>
            <div className="mb-8 flex animate-rise items-start justify-between gap-4">
              <div className="min-w-0 flex-1">
                <EditableTitle
                  key={reloads}
                  value={board.title}
                  label="Board title"
                  onSave={async (title) => {
                    if (await onRename(title)) {
                      setBoard((current) => current && { ...current, title });
                    } else {
                      setReloads((count) => count + 1);
                    }
                  }}
                  className="-ml-2 w-full text-4xl font-semibold"
                />
                <p className="mt-1 text-lg text-muted">
                  Drag cards between columns, or ask the assistant.
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2 pt-2">
                {saveFailed && (
                  <p
                    role="alert"
                    className="animate-pop rounded-full bg-danger/10 px-3 py-1 text-xs font-medium text-danger"
                  >
                    Could not save your change.
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => setChatOpen(!chatOpen)}
                  aria-expanded={chatOpen}
                  className={clsx(secondaryButtonClass, "flex items-center gap-2", chatOpen && "bg-black/5")}
                >
                  <AssistantOrb />
                  {chatOpen ? "Hide chat" : "AI chat"}
                </button>
              </div>
            </div>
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
                    onUpdate={(title, wipLimit) => save(api.updateColumn(column.id, title, wipLimit))}
                    onAddCard={(card) => save(api.createCard(column.id, card))}
                    onEditCard={(cardId, card) => save(api.updateCard(cardId, card))}
                    onDeleteCard={(cardId) => save(api.deleteCard(cardId))}
                  />
                ))}
              </div>
              <DragOverlay>
                {activeCard ? <KanbanCardPreview card={activeCard} /> : null}
              </DragOverlay>
            </DndContext>
          </>
        )}
      </main>
      <ChatSidebar boardId={boardId} open={chatOpen} onBoardChange={setBoard} />
    </div>
  );
};
