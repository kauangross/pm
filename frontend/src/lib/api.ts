import type { BoardData, BoardSummary, CardFields, FocusCard } from "@/lib/kanban";

const send = (path: string, method = "GET", body?: unknown) =>
  fetch(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

export type ChatMessage = { role: "user" | "assistant"; content: string };

export const MAX_MESSAGE_LENGTH = 4000;
export const MAX_GOAL_LENGTH = 1000;
const MAX_HISTORY = 20;

const request = async <T = BoardData>(path: string, method = "GET", body?: unknown): Promise<T> => {
  const response = await send(path, method, body);
  if (!response.ok) {
    if (response.status === 401) {
      window.location.reload();
    }
    throw new Error(`${method} ${path} failed with ${response.status}`);
  }
  return response.json();
};

export const getMe = async (): Promise<string | null> => {
  const response = await send("/api/me");
  return response.ok ? (await response.json()).username : null;
};

export const login = async (username: string, password: string) =>
  (await send("/api/login", "POST", { username, password })).ok;

export const register = async (username: string, password: string): Promise<string | null> => {
  const response = await send("/api/register", "POST", { username, password });
  if (response.ok) {
    return null;
  }
  return response.status === 409
    ? "That username is taken"
    : "Use 3 to 32 letters, numbers, dots, dashes or underscores, and a password of at least 8 characters";
};

export const logout = async () => {
  await send("/api/logout", "POST");
};

export const listBoards = () => request<BoardSummary[]>("/api/boards");

export const createBoard = (title: string) =>
  request<BoardSummary[]>("/api/boards", "POST", { title });

export const renameBoard = (boardId: string, title: string) =>
  request<BoardSummary[]>(`/api/boards/${boardId}`, "PATCH", { title });

export const deleteBoard = (boardId: string) =>
  request<BoardSummary[]>(`/api/boards/${boardId}`, "DELETE");

export const planBoard = (goal: string) =>
  request<BoardSummary[]>("/api/boards/plan", "POST", { goal });

export const getFocus = () => request<FocusCard[]>("/api/focus");

export const getBoard = (boardId: string) => request(`/api/boards/${boardId}`);

export const updateColumn = (columnId: string, title: string, wipLimit: number | null) =>
  request(`/api/columns/${columnId}`, "PATCH", { title, wip_limit: wipLimit });

const cardBody = ({ title, details, priority, dueDate }: CardFields) => ({
  title,
  details,
  priority,
  due_date: dueDate,
});

export const createCard = (columnId: string, card: CardFields) =>
  request("/api/cards", "POST", { column_id: columnId, ...cardBody(card) });

export const updateCard = (cardId: string, card: CardFields) =>
  request(`/api/cards/${cardId}`, "PATCH", cardBody(card));

export const moveCard = (cardId: string, columnId: string, position: number) =>
  request(`/api/cards/${cardId}/move`, "POST", { column_id: columnId, position });

export const deleteCard = (cardId: string) =>
  request(`/api/cards/${cardId}`, "DELETE");

export const chat = (boardId: string, message: string, history: ChatMessage[]) =>
  request<{ reply: string; board: BoardData }>(`/api/boards/${boardId}/chat`, "POST", {
    message,
    history: history.slice(-MAX_HISTORY),
  });
