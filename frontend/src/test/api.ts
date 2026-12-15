import type { BoardData } from "@/lib/kanban";

export const testBoard: BoardData = {
  columns: [
    { id: "col-1", title: "Backlog", cardIds: ["card-1", "card-2"] },
    { id: "col-2", title: "Done", cardIds: [] },
  ],
  cards: {
    "card-1": { id: "card-1", title: "Align roadmap", details: "Draft themes." },
    "card-2": { id: "card-2", title: "Gather signals", details: "" },
  },
};

// Responds to each fetch call with the next board, in order
export const mockBoardResponses = (...boards: BoardData[]) => {
  const fetchMock = vi.fn();
  for (const board of boards) {
    fetchMock.mockResolvedValueOnce(Response.json(board));
  }
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};

// The requests sent so far, as [method, url, parsed body]
export const sentRequests = (fetchMock: ReturnType<typeof vi.fn>) =>
  fetchMock.mock.calls.map(([url, init]) => [
    init.method,
    url,
    init.body === undefined ? undefined : JSON.parse(init.body),
  ]);
