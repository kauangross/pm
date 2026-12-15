# Frontend

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4. A single-page Kanban board. Built as a static export (`output: "export"` in `next.config.ts`, output in `out/`) that the backend serves at `/`. All state is in memory; there is no backend call yet.

## Structure

- `src/app/layout.tsx` - root layout, loads fonts (Space Grotesk for display, Manrope for body) via `next/font/google`
- `src/app/page.tsx` - renders `KanbanBoard`
- `src/app/globals.css` - Tailwind import and CSS variables for the color scheme (`--accent-yellow`, `--primary-blue`, `--secondary-purple`, `--navy-dark`, `--gray-text`, plus surface, stroke and shadow)
- `src/lib/kanban.ts` - types (`Card`, `Column`, `BoardData`), `initialData` (5 columns, 8 sample cards), `moveCard` (pure function for reordering and moving between columns), `createId`
- `src/components/KanbanBoard.tsx` - client component holding the board state; handles drag and drop (`@dnd-kit`), column rename, add, edit and delete card
- `src/components/KanbanColumn.tsx` - droppable column with an editable title input, sortable card list and `NewCardForm`
- `src/components/KanbanCard.tsx` - sortable card with title, details, Edit and Remove buttons. While editing it shows `CardForm` and drops the drag attributes and listeners (dnd-kit's `aria-disabled` would otherwise mark the form as disabled)
- `src/components/CardForm.tsx` - title and details form used for adding and editing cards (title required)
- `src/components/KanbanCardPreview.tsx` - card shown in the drag overlay
- `src/components/NewCardForm.tsx` - "Add a card" button that opens `CardForm`

## Data model

`BoardData` is `{ columns: Column[], cards: Record<string, Card> }`. A column holds an ordered `cardIds` list. Column ids start with `col-` and card ids with `card-`; `moveCard` relies on ids being unique across columns and cards.

## Behavior

- Columns are fixed (5); the title is renamed on every keystroke
- Cards can be added, edited, removed and dragged (within and across columns)

## Tests

- Unit (Vitest + Testing Library, jsdom): `src/lib/kanban.test.ts` (moveCard), `src/components/KanbanBoard.test.tsx` (render, rename, add, edit and remove). Run with `npm run test:unit`
- E2E (Playwright, Chromium): `tests/kanban.spec.ts` (load, add, edit and drag card). Runs against the Docker container on port 8000, so start it first with `scripts/start.sh`. Run with `npm run test:e2e`

## Conventions

- Components use `data-testid` (`column-<id>`, `card-<id>`) and accessible labels used by the tests
- Styling uses Tailwind classes with the CSS variables above; no component library
