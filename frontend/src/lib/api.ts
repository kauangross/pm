import type { BoardData } from "@/lib/kanban";

const send = (path: string, method = "GET", body?: unknown) =>
  fetch(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

const boardRequest = async (
  path: string,
  method = "GET",
  body?: unknown
): Promise<BoardData> => {
  const response = await send(path, method, body);
  if (!response.ok) {
    // Sessions live in server memory, so a server restart signs the user out;
    // reloading brings back the sign in form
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

export const logout = async () => {
  await send("/api/logout", "POST");
};

export const getBoard = () => boardRequest("/api/board");

export const renameColumn = (columnId: string, title: string) =>
  boardRequest(`/api/columns/${columnId}`, "PATCH", { title });

export const createCard = (columnId: string, title: string, details: string) =>
  boardRequest("/api/cards", "POST", { column_id: columnId, title, details });

export const updateCard = (cardId: string, title: string, details: string) =>
  boardRequest(`/api/cards/${cardId}`, "PATCH", { title, details });

export const moveCard = (cardId: string, columnId: string, position: number) =>
  boardRequest(`/api/cards/${cardId}/move`, "POST", { column_id: columnId, position });

export const deleteCard = (cardId: string) =>
  boardRequest(`/api/cards/${cardId}`, "DELETE");
