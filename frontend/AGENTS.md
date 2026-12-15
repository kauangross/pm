# Frontend

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4. A single-page Kanban board. Built as a static export (`output: "export"` in `next.config.ts`, output in `out/`) that the backend serves at `/`. Sign in goes through the backend; the board state is still in memory.

## Structure

- `src/app/layout.tsx` - root layout, loads the Inter font via `next/font/google`
- `src/app/page.tsx` - renders `App`
- `src/app/globals.css` - Tailwind import and `@theme` colors from the project color scheme, used as utilities (`accent`, `primary`, `secondary`, `navy`, `muted`, plus `surface` and `line`)
- `src/lib/api.ts` - backend calls (`getMe`, `login`, `logout`) using relative `/api` URLs
- `src/lib/kanban.ts` - types (`Card`, `Column`, `BoardData`), `initialData` (5 columns, 8 sample cards), `moveCard` (pure function for reordering and moving between columns), `createId`
- `src/components/App.tsx` - checks the session with `/api/me` on load, then shows `LoginForm` or `KanbanBoard`
- `src/components/LoginForm.tsx` - username and password form; shows an error on wrong credentials
- `src/components/KanbanBoard.tsx` - board state and Log out button in the header; handles drag and drop (`@dnd-kit`), column rename, add, edit and delete card
- `src/components/KanbanColumn.tsx` - droppable column with an editable title input, sortable card list and `NewCardForm`
- `src/components/KanbanCard.tsx` - sortable card with title, details, and Edit and Delete icon buttons shown on hover or focus. While editing it shows `CardForm` and drops the drag attributes and listeners (dnd-kit's `aria-disabled` would otherwise mark the form as disabled)
- `src/components/CardForm.tsx` - title and details form used for adding and editing cards (title required)
- `src/components/styles.tsx` - shared input and button classes and the `BrandMark`
- `src/components/KanbanCardPreview.tsx` - card shown in the drag overlay
- `src/components/NewCardForm.tsx` - "Add a card" button that opens `CardForm`

## Data model

`BoardData` is `{ columns: Column[], cards: Record<string, Card> }`. A column holds an ordered `cardIds` list. Column ids start with `col-` and card ids with `card-`; `moveCard` relies on ids being unique across columns and cards.

## Behavior

- The board is only shown after sign in; reload keeps the session; Log out returns to the sign in form
- Columns are fixed (5); the title is renamed on every keystroke
- Cards can be added, edited, removed and dragged (within and across columns)

## Tests

- Unit (Vitest + Testing Library, jsdom): `src/lib/kanban.test.ts` (moveCard), `src/components/KanbanBoard.test.tsx` (render, rename, add, edit and remove), `src/components/App.test.tsx` (sign in and log out, with a fake `fetch` backend). Run with `npm run test:unit`; coverage with `npx vitest run --coverage` (scoped to `src/`)
- E2E (Playwright, Chromium): `tests/auth.spec.ts` (wrong password, sign in, reload, log out), `tests/kanban.spec.ts` (load, add, edit and drag card; signs in first via `tests/auth.ts`). Runs against the Docker container on port 8000, so start it first with `scripts/start.sh`. Run with `npm run test:e2e`

## Conventions

- Components use `data-testid` (`column-<id>`, `card-<id>`) and accessible labels used by the tests
- Minimal design: thin top bar, light gray columns, white bordered cards; yellow for highlights, purple for primary actions
- Styling uses Tailwind utilities with the theme colors above and the classes in `styles.tsx`; no component library
