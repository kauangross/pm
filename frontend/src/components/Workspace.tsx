"use client";

import { useEffect, useState, type FormEvent } from "react";
import clsx from "clsx";
import { FocusView } from "@/components/FocusView";
import { KanbanBoard } from "@/components/KanbanBoard";
import {
  AssistantOrb,
  BrandMark,
  Icon,
  icons,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/components/styles";
import * as api from "@/lib/api";
import type { BoardSummary } from "@/lib/kanban";

type WorkspaceProps = {
  username: string;
  onLogout: () => void;
};

export const Workspace = ({ username, onLogout }: WorkspaceProps) => {
  const [boards, setBoards] = useState<BoardSummary[]>([]);
  const [boardId, setBoardId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [failed, setFailed] = useState(false);
  const [focusOpen, setFocusOpen] = useState(false);
  const [planning, setPlanning] = useState<"closed" | "open" | "waiting" | "failed">("closed");
  const [goal, setGoal] = useState("");

  const openBoard = (id: string) => {
    setBoardId(id);
    setFocusOpen(false);
  };

  useEffect(() => {
    api.listBoards().then((list) => {
      setBoards(list);
      setBoardId(list[0]?.id ?? null);
    });
  }, []);

  const update = async (change: Promise<BoardSummary[]>) => {
    setFailed(false);
    try {
      const list = await change;
      setBoards(list);
      return list;
    } catch {
      setFailed(true);
      return null;
    }
  };

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const title = newTitle.trim();
    if (!title) {
      return;
    }
    const list = await update(api.createBoard(title));
    if (list) {
      openBoard(list[list.length - 1].id);
      setNewTitle("");
      setCreating(false);
    }
  };

  const handleDelete = async (board: BoardSummary) => {
    if (!window.confirm(`Delete "${board.title}" and all its cards?`)) {
      return;
    }
    const list = await update(api.deleteBoard(board.id));
    if (list && board.id === boardId) {
      setBoardId(list[0].id);
    }
  };

  const handlePlan = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!goal.trim()) {
      return;
    }
    setPlanning("waiting");
    try {
      const list = await api.planBoard(goal.trim());
      setBoards(list);
      openBoard(list[list.length - 1].id);
      setGoal("");
      setPlanning("closed");
    } catch {
      setPlanning("failed");
    }
  };

  const navItemClass = (active: boolean) =>
    clsx(
      "min-w-0 flex-1 truncate rounded-xl px-3 py-2 text-left text-sm transition",
      active
        ? "bg-white font-medium text-ink shadow-[0_1px_3px_rgba(0,0,0,0.06)]"
        : "text-muted hover:bg-black/[0.04] hover:text-ink"
    );

  return (
    <div className="flex h-screen flex-col">
      <header className="z-10 flex h-12 shrink-0 items-center justify-between border-b border-black/[0.06] bg-white/70 px-6 backdrop-blur-xl backdrop-saturate-150">
        <div className="flex items-center gap-2.5">
          <BrandMark className="h-5 w-5" />
          <h1 className="text-sm font-semibold tracking-tight">Kanban Studio</h1>
        </div>
        <div className="flex items-center gap-1">
          <span className="mr-2 text-xs font-medium text-muted">{username}</span>
          <button type="button" onClick={onLogout} className={secondaryButtonClass}>
            Log out
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <nav
          aria-label="Boards"
          className="flex w-52 shrink-0 animate-rise flex-col gap-0.5 overflow-y-auto border-r border-black/[0.06] bg-white/40 p-3"
        >
          <button
            type="button"
            onClick={() => setFocusOpen(true)}
            aria-current={focusOpen ? "page" : undefined}
            className={clsx(navItemClass(focusOpen), "flex flex-none items-center gap-2")}
          >
            <Icon path={icons.focus} />
            Focus
          </button>
          <p className="px-2 pb-2 pt-5 text-[11px] font-semibold uppercase tracking-wider text-muted">
            Boards
          </p>
          {boards.map((board) => (
            <div key={board.id} className="group flex items-center gap-1">
              <button
                type="button"
                onClick={() => openBoard(board.id)}
                aria-current={!focusOpen && board.id === boardId ? "page" : undefined}
                className={navItemClass(!focusOpen && board.id === boardId)}
              >
                {board.title}
              </button>
              {boards.length > 1 && (
                <button
                  type="button"
                  onClick={() => handleDelete(board)}
                  aria-label={`Delete ${board.title}`}
                  className="rounded-full p-1.5 text-muted opacity-0 transition hover:bg-black/5 hover:text-danger focus:opacity-100 group-hover:opacity-100"
                >
                  <Icon path={icons.trash} />
                </button>
              )}
            </div>
          ))}
          {creating ? (
            <form onSubmit={handleCreate} className="mt-1 animate-pop">
              <input
                value={newTitle}
                onChange={(event) => setNewTitle(event.target.value)}
                onBlur={() => !newTitle.trim() && setCreating(false)}
                onKeyDown={(event) => event.key === "Escape" && setCreating(false)}
                placeholder="Board name"
                aria-label="Board name"
                maxLength={80}
                className={inputClass}
                autoFocus
              />
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setCreating(true)}
              className="mt-1 flex items-center gap-2 rounded-xl px-3 py-2 text-left text-sm text-muted transition hover:bg-black/[0.04] hover:text-primary"
            >
              <Icon path={icons.plus} />
              New board
            </button>
          )}
          {planning === "closed" ? (
            <button
              type="button"
              onClick={() => setPlanning("open")}
              className="flex items-center gap-2 rounded-xl px-3 py-2 text-left text-sm text-muted transition hover:bg-black/[0.04] hover:text-primary"
            >
              <AssistantOrb />
              Plan with AI
            </button>
          ) : (
            <form onSubmit={handlePlan} className="mt-1 animate-pop space-y-2">
              <textarea
                value={goal}
                onChange={(event) => setGoal(event.target.value)}
                placeholder="Describe a goal, like: launch my podcast in 6 weeks"
                aria-label="Goal"
                maxLength={api.MAX_GOAL_LENGTH}
                rows={4}
                disabled={planning === "waiting"}
                className={`${inputClass} resize-none`}
                autoFocus
              />
              {planning === "failed" && (
                <p role="alert" className="px-1 text-xs text-danger">
                  Could not plan the board. Try again.
                </p>
              )}
              <div className="flex items-center gap-1">
                <button type="submit" disabled={planning === "waiting"} className={primaryButtonClass}>
                  {planning === "waiting" ? "Planning..." : "Plan board"}
                </button>
                {planning !== "waiting" && (
                  <button type="button" onClick={() => setPlanning("closed")} className={secondaryButtonClass}>
                    Cancel
                  </button>
                )}
              </div>
            </form>
          )}
          {failed && (
            <p role="alert" className="px-2 pt-2 text-xs text-danger">
              Could not update your boards.
            </p>
          )}
        </nav>
        {focusOpen && <FocusView onOpenBoard={openBoard} />}
        {!focusOpen && boardId && (
          <KanbanBoard
            key={boardId}
            boardId={boardId}
            onRename={async (title) => (await update(api.renameBoard(boardId, title))) !== null}
          />
        )}
      </div>
    </div>
  );
};
