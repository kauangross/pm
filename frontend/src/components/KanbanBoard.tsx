"use client";

import { useEffect, useState } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
  closestCorners,
  pointerWithin,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { ChatSidebar } from "@/components/ChatSidebar";
import { KanbanColumn } from "@/components/KanbanColumn";
import { KanbanCardPreview } from "@/components/KanbanCardPreview";
import { BrandMark, secondaryButtonClass } from "@/components/styles";
import * as api from "@/lib/api";
import { moveCard, type BoardData } from "@/lib/kanban";

// Prefer what is under the pointer: the card if over one, else the column (also
// when it is empty). closestCorners alone favors small cards in nearby columns
// over a tall empty column, so drops there failed.
const collisionDetection: CollisionDetection = (args) => {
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

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    })
  );

  useEffect(() => {
    api.getBoard().then(setBoard);
  }, []);

  const handleDragStart = (event: DragStartEvent) => {
    setActiveCardId(event.active.id as string);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveCardId(null);

    if (!board || !over || active.id === over.id) {
      return;
    }

    const cardId = active.id as string;
    const columns = moveCard(board.columns, cardId, over.id as string);
    const target = columns.find((column) => column.cardIds.includes(cardId));
    if (columns === board.columns || !target) {
      return;
    }

    // Show the move right away so the card does not jump back while saving
    setBoard({ ...board, columns });
    api.moveCard(cardId, target.id, target.cardIds.indexOf(cardId)).then(setBoard);
  };

  const handleRenameColumn = (columnId: string, title: string) => {
    api.renameColumn(columnId, title).then(setBoard);
  };

  const handleAddCard = (columnId: string, title: string, details: string) => {
    api.createCard(columnId, title, details).then(setBoard);
  };

  const handleEditCard = (cardId: string, title: string, details: string) => {
    api.updateCard(cardId, title, details).then(setBoard);
  };

  const handleDeleteCard = (cardId: string) => {
    api.deleteCard(cardId).then(setBoard);
  };

  const activeCard = board && activeCardId ? board.cards[activeCardId] : null;

  return (
    <div className="flex h-screen flex-col">
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-line px-6">
        <div className="flex items-center gap-2.5">
          <BrandMark />
          <h1 className="text-sm font-semibold tracking-tight">Kanban Studio</h1>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setChatOpen(!chatOpen)}
            aria-expanded={chatOpen}
            className={secondaryButtonClass}
          >
            {chatOpen ? "Hide chat" : "AI chat"}
          </button>
          <button type="button" onClick={onLogout} className={secondaryButtonClass}>
            Log out
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <main className="flex min-w-0 flex-1 flex-col overflow-auto p-6">
          {board && (
            <DndContext
              sensors={sensors}
              collisionDetection={collisionDetection}
              onDragStart={handleDragStart}
              onDragEnd={handleDragEnd}
            >
              <div className="grid flex-1 grid-cols-[repeat(5,minmax(200px,1fr))] gap-4">
                {board.columns.map((column) => (
                  <KanbanColumn
                    key={column.id}
                    column={column}
                    cards={column.cardIds.map((cardId) => board.cards[cardId])}
                    onRename={handleRenameColumn}
                    onAddCard={handleAddCard}
                    onEditCard={handleEditCard}
                    onDeleteCard={handleDeleteCard}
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
