# Frontend

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4. A single-page Kanban board. Built as a static export (`output: "export"` in `next.config.ts`, output in `out/`) that the backend serves at `/`. Sign in, the board and the AI chat go through the backend API; the board is stored per user in SQLite.

## Structure

- `src/app/layout.tsx` - root layout, loads the Inter font via `next/font/google`
- `src/app/page.tsx` - renders `App`
- `src/app/globals.css` - Tailwind import and `@theme` colors from the project color scheme, used as utilities (`accent`, `primary`, `secondary`, `navy`, `muted`, plus `surface` and `line`)
- `src/lib/api.ts` - backend calls using relative `/api` URLs: session (`getMe`, `login`, `logout`) board (`getBoard`, `renameColumn`, `createCard`, `updateCard`, `moveCard`, `deleteCard`) and `chat(message, history)`, which returns `{reply, board}`. Board and chat calls return the full board; a 401 reloads the page to show sign in (sessions are lost when the server restarts)
- `src/lib/kanban.ts` - types (`Card`, `Column`, `BoardData`) and `moveCard` (pure function for reordering and moving between columns, used to compute the target column and position of a drag)
- `src/components/App.tsx` - checks the session with `/api/me` on load, then shows `LoginForm` or `KanbanBoard`
- `src/components/LoginForm.tsx` - username and password form; shows an error on wrong credentials
- `src/components/KanbanBoard.tsx` - loads the board from the API and replaces it with the board each change returns; header with the chat toggle and Log out; drag and drop (`@dnd-kit`) shows the move right away, then saves it. The layout fills the viewport: the board area scrolls, the chat sidebar sits on the right
- `src/components/ChatSidebar.tsx` - AI chat on the right: message list, input and Send, "Thinking..." while waiting. History lives in React state and is sent with each message; the returned board replaces the board on screen. On failure it shows an error and puts the message back in the input, leaving it out of the history. Hidden (not unmounted) when closed, so the conversation is kept
- `src/components/KanbanColumn.tsx` - droppable column with a title input (saved on blur or Enter; empty reverts), sortable card list and `NewCardForm`
- `src/components/KanbanCard.tsx` - sortable card with title, details, and Edit and Delete icon buttons shown on hover or focus. While editing it shows `CardForm` and drops the drag attributes and listeners (dnd-kit's `aria-disabled` would otherwise mark the form as disabled)
- `src/components/CardForm.tsx` - title and details form used for adding and editing cards (title required)
- `src/components/styles.tsx` - shared input and button classes and the `BrandMark`
- `src/components/KanbanCardPreview.tsx` - card shown in the drag overlay
- `src/components/NewCardForm.tsx` - "Add a card" button that opens `CardForm`

## Data model

`BoardData` is `{ columns: Column[], cards: Record<string, Card> }`. A column holds an ordered `cardIds` list. Column ids start with `col-` and card ids with `card-`; `moveCard` relies on ids being unique across columns and cards.

## Behavior

- The board is only shown after sign in; reload keeps the session; Log out returns to the sign in form
- Columns are fixed (5) and can be renamed
- Cards can be added, edited, removed and dragged (within and across columns)
- The AI chat can create, edit, move and delete cards; the board updates without reloading. The chat starts open and can be hidden from the header; the conversation is lost on reload

## Tests

- Unit (Vitest + Testing Library, jsdom): `src/lib/kanban.test.ts` (moveCard), `src/components/KanbanBoard.test.tsx` (each action sends the right request and renders the returned board), `src/components/App.test.tsx` (sign in and log out), `src/components/ChatSidebar.test.tsx` (reply, board update, history, hide and show, error and retry). `fetch` is mocked; shared fixtures in `src/test/api.ts`. Run with `npm run test:unit`; coverage with `npx vitest run --coverage` (scoped to `src/`)
- E2E (Playwright, Chromium): `tests/auth.spec.ts` (wrong password, sign in, reload, log out), `tests/kanban.spec.ts` (load; add, edit, delete, move and rename persist after reload; drop into an empty column), `tests/chat.spec.ts` (a chat reply updates the board; `/api/chat` is answered by Playwright route interception, since the container has no API key). Playwright builds the image and runs its own `pm-e2e` container on port 8001 without a volume, so each run starts with an empty database and real data is never touched. Requires Docker. Run with `npm run test:e2e`

## Conventions

- Components use `data-testid` (`column-<id>`, `card-<id>`) and accessible labels used by the tests
- Minimal design: thin top bar, light gray columns, white bordered cards; yellow for highlights, purple for primary actions
- Styling uses Tailwind utilities with the theme colors above and the classes in `styles.tsx`; no component library
