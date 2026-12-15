# Frontend

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4. A single-page workspace of Kanban boards. Built as a static export (`output: "export"` in `next.config.ts`, output in `out/`) that the backend serves at `/`. Accounts, boards and the AI chat go through the backend API; boards are stored per user in SQLite.

## Structure

- `src/app/layout.tsx` - root layout, loads the Inter font via `next/font/google` (fallback after the system font, so Apple devices get SF Pro)
- `src/app/page.tsx` - renders `App`
- `src/app/globals.css` - Tailwind import and `@theme`: colors from the project color scheme, used as utilities (`ink`, `muted`, `primary`, `primary-hover`, `surface`, `line`, `danger`), the system font stack, and the animations `animate-rise` (fade up, used for page entrances with staggered delays), `animate-pop` (shorter rise for messages and alerts), `animate-slide-in` (chat sidebar) and `animate-orbit` (spinning assistant orb). `prefers-reduced-motion` turns animations and transitions off
- `src/lib/api.ts` - backend calls using relative `/api` URLs: session (`getMe`, `login`, `register`, which returns an error message or `null`, `logout`), board list (`listBoards`, `createBoard`, `renameBoard`, `deleteBoard`, each returning the list), board contents (`getBoard(boardId)`, `renameColumn`, `createCard`, `updateCard`, `moveCard`, `deleteCard`) and `chat(boardId, message, history)`, which sends only the last 20 messages of the history (the backend limit) and returns `{reply, board}`. Board and chat calls return the full board; a 401 reloads the page to show sign in (for example when the session expired)
- `src/lib/kanban.ts` - types (`Card`, `Column`, `BoardData`) and `moveCard` (pure function for reordering and moving between columns, used to compute the target column and position of a drag)
- `src/components/App.tsx` - checks the session with `/api/me` on load, then shows `LoginForm` or `Workspace`; if the server cannot be reached it shows `LoginForm`
- `src/components/LoginForm.tsx` - username and password form with two modes, Sign in and Create account (a link switches between them); shows an error on wrong credentials, a taken username or an invalid account, and "Could not reach the server" on a network error
- `src/components/Workspace.tsx` - header (brand, username, Log out) and a Boards sidebar: the user's boards (the open one has `aria-current="page"`), "New board" (inline input, Enter creates and opens it, Escape cancels) and a Delete button per board on hover or focus, after a confirm; hidden when only one board is left. Shows the open board as `<KanbanBoard key={boardId}>`, so switching boards starts from a fresh state (including the chat). A failed change shows "Could not update your boards."
- `src/components/EditableTitle.tsx` - input that saves a title on blur or Enter, and puts back the saved title when left empty; used for board and column titles
- `src/components/KanbanBoard.tsx` - loads its board (`boardId`) from the API and replaces it with the board each change returns; heading with the editable board title (renaming goes through `Workspace`, which updates the list) and the chat toggle; drag and drop (`@dnd-kit`, pointer and keyboard) shows the move right away, then saves it. If a change fails, it shows "Could not save your change." next to the chat toggle and reloads the board from the server, so an unsaved drag does not stay on screen; the columns are remounted (a `key` on the grid), so a column title that failed to save goes back to the saved one. Collision detection uses what is under the pointer, else `closestCorners`; a keyboard drag (no pointer) uses `rectIntersection`, since `closestCorners` lets a card's old position beat a tall column. The layout fills the viewport: the board area scrolls, the chat sidebar sits on the right
- `src/components/ChatSidebar.tsx` - AI chat on the right: message list (bubbles, user in blue), empty state "How can I help?", pill input and a round Send button (arrow icon, `aria-label="Send"`), "Thinking..." while waiting. History lives in React state and is sent with each message; the returned board replaces the board on screen. On failure it shows an error and puts the message back in the input, leaving it out of the history. Hidden (not unmounted) when closed, so the conversation is kept; it slides in again each time it is shown
- `src/components/KanbanColumn.tsx` - droppable column (its `index` staggers the entrance animation) with an `EditableTitle`, sortable card list and `NewCardForm`
- `src/components/KanbanCard.tsx` - sortable card with title, details, and Edit and Delete icon buttons shown on hover or focus. The card is also the drag activator node, so Enter or Space on its buttons presses the button instead of starting a keyboard drag. While editing it shows `CardForm` and drops the drag attributes and listeners (dnd-kit's `aria-disabled` would otherwise mark the form as disabled)
- `src/components/CardForm.tsx` - title and details form used for adding and editing cards (title required)
- `src/components/styles.tsx` - shared classes (`fieldClass` without corners, `inputClass`, `solidButtonClass` without size, `primaryButtonClass`, `secondaryButtonClass`), the stroke `Icon` and its `icons` paths, the `BrandMark` (SVG of three columns) and the `AssistantOrb` (gradient dot that marks the AI)
- `src/components/KanbanCardPreview.tsx` - card shown in the drag overlay
- `src/components/NewCardForm.tsx` - "Add a card" button that opens `CardForm`

## Data model

`BoardSummary` is `{ id, title }` (`board-` ids). `BoardData` is a `BoardSummary` plus `{ columns: Column[], cards: Record<string, Card> }`. A column holds an ordered `cardIds` list. Column ids start with `col-` and card ids with `card-`; `moveCard` relies on ids being unique across columns and cards.

## Behavior

- Boards are only shown after sign in or registration; reload keeps the session; Log out returns to the sign in form
- A user has several boards: create, rename (from the board title), switch and delete them; the first board opens after sign in, and the last one cannot be deleted
- Each board has 5 fixed columns that can be renamed
- Cards can be added, edited, removed and dragged (within and across columns), with the mouse or the keyboard (focus a card, Space to pick up, arrow keys to move, Space to drop)
- The AI chat can create, edit, move and delete cards; the open board updates without reloading. The chat starts open and can be hidden; the conversation belongs to the open board and is lost on reload or when switching boards

## Tests

- Unit (Vitest + Testing Library, jsdom): `src/lib/kanban.test.ts` (moveCard: up and down in a column, to another column, to the end of a column, unknown ids), `src/components/KanbanBoard.test.tsx` (each action sends the right request and renders the returned board; a failed change shows an error and reloads the board; a failed rename puts back the saved title), `src/components/App.test.tsx` (sign in and log out; create an account; taken username; unreachable server), `src/components/Workspace.test.tsx` (list and open the first board; switch; create; cancel with Escape; rename from the title; delete with and without confirming; open another board after deleting the open one; error), `src/components/ChatSidebar.test.tsx` (reply, board update, history, hide and show, error and retry). `fetch` is mocked; shared fixtures in `src/test/api.ts`. Run with `npm run test:unit`; coverage with `npx vitest run --coverage` (scoped to `src/`)
- E2E (Playwright, Chromium): `tests/auth.spec.ts` (wrong password, sign in, reload, log out), `tests/kanban.spec.ts` (load; add, edit, delete, move and rename persist after reload; move with the keyboard; Enter on a card's Edit button opens the form; a move that fails to save goes back with an error; drop into an empty column), `tests/boards.spec.ts` (a new account creates, switches, renames and deletes boards and its cards stay on their board after reload; accounts do not see each other's boards; a taken username), `tests/chat.spec.ts` (a chat reply updates the board; `/api/boards/*/chat` is answered by Playwright route interception, since the container has no API key). Playwright builds the image and runs its own `pm-e2e` container on 127.0.0.1:8001 without a volume, so each run starts with an empty database and real data is never touched. Requires Docker. Run with `npm run test:e2e`

## Conventions

- Components use `data-testid` (`column-<id>`, `card-<id>`) and accessible labels used by the tests
- Minimal, Apple-inspired design: translucent blurred top bar, large "Board" heading, light gray rounded columns, borderless white cards with soft shadows that deepen on hover, pill buttons; blue is the only accent color. Motion is short and eased (`--ease-apple`)
- Styling uses Tailwind utilities with the theme colors above and the classes in `styles.tsx`; no component library
