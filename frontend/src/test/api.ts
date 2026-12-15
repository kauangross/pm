import type { BoardData } from "@/lib/kanban";

export const testBoard: BoardData = {
  id: "board-1",
  title: "Roadmap",
  columns: [
    { id: "col-1", title: "Backlog", wipLimit: null, cardIds: ["card-1", "card-2"] },
    { id: "col-2", title: "Done", wipLimit: null, cardIds: [] },
  ],
  cards: {
    "card-1": { id: "card-1", title: "Align roadmap", details: "Draft themes.", priority: "none", dueDate: null },
    "card-2": { id: "card-2", title: "Gather signals", details: "", priority: "none", dueDate: null },
  },
};

export const summaryOf = ({ id, title }: BoardData) => ({ id, title });

export const mockBoardResponses = (...bodies: unknown[]) => {
  const fetchMock = vi.fn();
  for (const body of bodies) {
    fetchMock.mockResolvedValueOnce(Response.json(body));
  }
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};

export const sentRequests = (fetchMock: ReturnType<typeof vi.fn>) =>
  fetchMock.mock.calls.map(([url, init]) => [
    init.method,
    url,
    init.body === undefined ? undefined : JSON.parse(init.body),
  ]);
