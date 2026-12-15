"use client";

import { useEffect, useState } from "react";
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
import { BrandMark, secondaryButtonClass } from "@/components/styles";
import * as api from "@/lib/api";
import { moveCard, type BoardData } from "@/lib/kanban";

// Prefer what is under the pointer: the card if over one, else the column (also
// when it is empty). closestCorners alone favors small cards in nearby columns
// over a tall column, so drops there failed. A keyboard drag has no pointer, so
// it uses what the moved card overlaps, for the same reason.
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

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  useEffect(() => {
    api.getBoard().then(setBoard);
  }, []);

  // Show the board the server returns; if the change fails, show what the server
  // has, so a drag that was not saved does not stay on screen
  const save = async (change: Promise<BoardData>) => {
    setSaveFailed(false);
    try {
      setBoard(await change);
    } catch {
      setSaveFailed(true);
      api.getBoard().then(setBoard, () => {});
    }
  };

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
    save(api.moveCard(cardId, target.id, target.cardIds.indexOf(cardId)));
  };

  const handleRenameColumn = (columnId: string, title: string) => {
    save(api.renameColumn(columnId, title));
  };

  const handleAddCard = (columnId: string, title: string, details: string) => {
    save(api.createCard(columnId, title, details));
  };

  const handleEditCard = (cardId: string, title: string, details: string) => {
    save(api.updateCard(cardId, title, details));
  };

  const handleDeleteCard = (cardId: string) => {
    save(api.deleteCard(cardId));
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
          {saveFailed && (
            <p role="alert" className="mr-2 text-xs text-secondary">
              Could not save your change.
            </p>
          )}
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
