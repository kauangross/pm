# Project plan

Each part ends with tests and success criteria. The agent checks off substeps as they are completed. Parts marked "user sign-off" stop until the user approves.

## Decisions

- Frontend: the existing Next.js app, built as a static export (`output: "export"`) and served by FastAPI at `/`. The frontend calls the backend with relative `/api/...` URLs.
- Backend: FastAPI in `backend/`, managed with uv, single Docker container, port 8000.
- Auth: hardcoded credentials `user` / `password`. A successful `POST /api/login` sets an HTTP-only session cookie. Sessions are kept in memory, so restarting the server logs users out.
- Database: SQLite with a normalized schema (users, boards, columns, cards). The file is created if missing and lives in a Docker volume so data survives restarts.
- Board API: every mutation returns the full board in the same shape the frontend already uses (`BoardData`), so the frontend just replaces its state.
- Cards can be created, edited (title and details), moved and deleted. Columns are fixed (5) and can only be renamed, by the user only.
- AI: OpenRouter, model `openai/gpt-oss-120b`, via the `openai` Python SDK. The AI can create, edit, move and delete cards. It cannot rename or otherwise change columns. New cards always go at the end of their column. Reasoning effort is set to low so chat replies come back quickly.
- Chat history is kept only in the frontend and sent with each request. It is not stored in the database.
- Design: minimal and professional (thin top bar, light gray columns, white bordered cards, Inter font). The color scheme from AGENTS.md is defined as Tailwind theme colors (`accent`, `primary`, `secondary`, `navy`, `muted`).
- Versions: Python 3.15, Node 26 (Docker build), Next.js 16, React 19, FastAPI.
- E2E tests: Playwright builds the image and runs its own `pm-e2e` container on port 8001 without a volume, so every run starts from an empty database and never touches real data.
- uv is not installed on the development machine; backend tests run in a uv container (command in `backend/AGENTS.md`).

## Testing approach

Target: about 80% line coverage of application code (frontend `src/`, backend `app/`), where it can be reached with meaningful tests. Coverage is a check on what we may have missed, not a goal in itself, and it is not enforced as a failing threshold.

- Each test covers a behavior a user or API client relies on, or a real risk: auth, ownership between users, card ordering, data persistence, applying AI operations
- Test through public interfaces (rendered UI, HTTP routes), not internal details or mocks. The exception is paid external services (OpenRouter), which are mocked, plus a few live tests that are skipped without an API key
- Prefer one test that walks through a flow over several tests that overlap
- Use parametrized tests when the same rule applies to many routes (for example, every board route requires sign-in)
- Do not test trivial code (layout, drag overlay preview, config) or framework behavior
- If coverage stays below 80%, list the uncovered code and why it is not worth testing, instead of adding filler tests
- Measured with `npx vitest run --coverage` (scoped to `src/`, excluding test files) and `uv run pytest --cov=app`

## Part 1: Plan

- [x] Review AGENTS.md and the existing frontend
- [x] Resolve open questions with the user (see Decisions)
- [x] Write this detailed plan
- [x] Create `frontend/AGENTS.md` describing the existing code
- [x] User sign-off on this plan

Success criteria: the user approves the plan.

## Part 2: Scaffolding

- [x] `backend/pyproject.toml` (uv) with FastAPI and uvicorn; `backend/app/main.py`
- [x] `GET /api/health` returns `{"status": "ok"}`
- [x] Serve a placeholder `static/index.html` at `/` that calls `/api/health` and shows the result
- [x] Dockerfile: Python slim image with uv, runs uvicorn on port 8000
- [x] `.dockerignore` (node_modules, .next, out, .venv, .env, test output)
- [x] `scripts/start.sh` and `scripts/stop.sh` (Mac and Linux), `scripts/start.ps1` and `scripts/stop.ps1` (Windows). Start builds the image and runs the container detached with `--env-file .env` and a named volume for data; stop removes the container
- [x] pytest set up in backend with a test for `/api/health`
- [x] Add `frontend/test-results/` to `.gitignore` and untrack it
- [x] Update `backend/AGENTS.md` and `scripts/AGENTS.md`; minimal root `README.md` with start/stop instructions

Tests:
- `uv run pytest` passes (health endpoint)
- Manual: `scripts/start.sh`, open http://localhost:8000, page shows the API response; `scripts/stop.sh` stops it (Windows scripts tested by the user on Windows)

Success criteria: one command starts the container, the static page and the API both respond, one command stops it.

## Part 3: Add in Frontend

- [x] Set `output: "export"` in `next.config.ts`; confirm `npm run build` produces `frontend/out/`
- [x] Multi-stage Dockerfile: Node stage builds the frontend, Python stage copies `out/` into the static directory served by FastAPI
- [x] Remove the placeholder page from Part 2
- [x] Add card editing: an "Edit" button on each card opens an inline form (title, details) with Save and Cancel; Save updates the card
- [x] Unit tests (Vitest) for card editing, including cancel leaving the card unchanged
- [x] Point Playwright at the container (superseded in Part 7: e2e now runs its own container on port 8001)
- [x] Playwright e2e for editing a card; existing e2e tests pass against the container
- [x] Fix the Vitest globals type reference (`vitest/globals`), which made `tsc` fail on test files
- [x] Card in edit mode drops the drag attributes: dnd-kit's `aria-disabled` otherwise marked the form as disabled

Tests:
- `npm run test:unit` passes
- `npm run test:e2e` passes against the running container

Success criteria: http://localhost:8000 shows the Kanban demo from the container, and cards can be edited.

Result: done. 9 unit tests, 4 e2e tests.

## Part 4: Fake user sign in

- [x] Backend: `POST /api/login` (checks `user` / `password`, sets session cookie, 401 otherwise), `POST /api/logout` (clears it), `GET /api/me` (returns username or 401)
- [x] Frontend: on load, call `/api/me`; show a login form when not signed in, the board when signed in
- [x] Login form shows an error on bad credentials
- [x] Log out button in the board header returns to the login form
- [x] Coverage setup: scope Vitest coverage to `src/` (excluding test files); add `pytest-cov` to the backend dev dependencies; ESLint ignores `coverage/`

Tests:
- Backend: session flow (login sets cookie, `/api/me` returns the user, logout, `/api/me` returns 401); wrong credentials return 401 without a cookie
- Unit (fetch mocked): wrong credentials show an error; correct credentials show the board
- E2E: wrong password shows an error; sign in, reload stays signed in, log out returns to the login form

Success criteria: the board is only visible after signing in, logout works, and coverage is measured for both frontend and backend.

Result: done. Backend 3 tests (100%), frontend 11 unit tests (87%), 6 e2e tests.

### Redesign (requested after Part 4)

- [x] Minimal, professional design (see Decisions); login and board restyled, no behavior change except that a card without details no longer shows "No details yet."
- [x] Card actions are icon buttons (edit, delete) shown on hover or keyboard focus
- [x] Shared input and button classes in `frontend/src/components/styles.tsx`

## Part 5: Database modeling (user sign-off)

- [x] Write `docs/DATABASE.md` with the proposed normalized schema. Starting proposal:
  - `users(id, username unique, created_at)` (no password column while sign in is hardcoded)
  - `boards(id, user_id unique -> users, created_at)` (one board per user for the MVP)
  - `columns(id, board_id -> boards, title, position)`
  - `cards(id, column_id -> columns, title, details, position)`
- [x] Document ordering (integer `position` within a column, rewritten on move), id format exposed by the API (prefixed strings such as `col-3` and `card-12` so the frontend drag logic keeps working), and seeding (on first sign-in a user gets a board with the 5 default columns: Backlog, Discovery, In Progress, Review, Done)
- [x] Document how the database file is created and where it lives (Docker volume)
- [x] User sign-off

Success criteria: the user approves `docs/DATABASE.md`.

Result: approved.

### Fix: dropping a card into an empty column (reported after Part 5)

- [x] Root cause: `closestCorners` compares corner distances, and a tall empty column's bottom corners are far from the dragged card, so small cards in nearby columns always won
- [x] Fix: collision detection uses `pointerWithin` first (the card under the pointer, else the column), falling back to `closestCorners`
- [x] E2E regression test: drop a card into an empty column (confirmed failing before the fix)

## Part 6: Backend

- [x] SQLite access with the standard library `sqlite3`; schema created on startup if the file does not exist
- [x] Seed the `user` row and their default board on first sign-in
- [x] Routes, all requiring the session cookie and scoped to the signed-in user:
  - `GET /api/board`
  - `PATCH /api/columns/{id}` (title)
  - `POST /api/cards` (column_id, title, details)
  - `PATCH /api/cards/{id}` (title, details)
  - `POST /api/cards/{id}/move` (column_id, position)
  - `DELETE /api/cards/{id}`
- [x] Every route returns the full board
- [x] Update `backend/AGENTS.md`

Tests (pytest, temporary database per test):
- Database file and schema are created when missing; a new user gets the 5 default columns
- Happy path for each route, checking the returned board
- Parametrized: every board route returns 401 without the session cookie
- Parametrized: card routes return 404 for a card that belongs to another user (ownership is the real risk; unknown ids follow the same code path), plus a malformed id
- Data persists when the app restarts with the same database
- Move within a column and across columns keeps positions contiguous; delete closes the gap

Success criteria: all backend tests pass, backend coverage is about 80% (or gaps explained), and board changes persist across container restarts.

Result: done. 23 backend tests, 99% coverage (the only uncovered line is a signed-in user without a database row, which only happens if the database is deleted while the server runs). Persistence across a container restart checked through the API.

## Part 7: Frontend + Backend

- [x] Small API client module in `frontend/src/lib/api.ts`
- [x] Board loads from `GET /api/board` after sign in
- [x] Rename, add, edit, move and delete call the API and replace the board with the response
- [x] Column rename saves on blur or Enter, not on every keystroke
- [x] Remove `initialData` from the frontend
- [x] E2E runs against its own container (port 8001, no volume) so tests start from an empty database and never touch real data

Tests:
- Update the existing unit tests to mock fetch: the board renders what the API returns, and each action sends the right request and renders the returned board
- Unit: column rename sends one request on blur, not one per keystroke
- E2E: one flow that adds, edits, moves and deletes cards and renames a column, then reloads and checks everything persisted
- Manual: data survives `scripts/stop.sh` followed by `scripts/start.sh` (confirmed by the user in the browser)

Success criteria: the board is persistent per user, every existing feature still works, and frontend coverage is about 80% (or gaps explained).

Result: done. 12 unit tests, 5 e2e tests, frontend coverage 86%. Not unit tested: drag handlers (covered by e2e), the reload on 401, layout files, and some `moveCard` edge branches. A 401 from a board request reloads the page, since sessions are lost when the server restarts.

## Part 8: AI connectivity

- [x] Add the `openai` package; client with base URL `https://openrouter.ai/api/v1` and `OPENROUTER_API_KEY` from the environment
- [x] `backend/app/ai.py` with a function that sends messages to `openai/gpt-oss-120b` (reasoning effort low) and returns the reply
- [x] Confirm that the model accepts `response_format` with the Part 9 operations schema (the union of the four operation types, not a toy schema) on OpenRouter, with provider routing `require_parameters` if needed. If the union is rejected (Pydantic unions can produce `oneOf`), use one flat operation object `{type, card_id, column_id, title, details, position}` with the fields an operation does not use set to null
- [x] Update `backend/AGENTS.md`

Tests:
- pytest live test: ask "What is 2+2?" and check the answer contains 4; skipped when `OPENROUTER_API_KEY` is not set
- Manual: the same call from inside the running container with `docker exec pm-app python -c ...`

Success criteria: a real response from the model is received inside the container, and the structured output schema for Part 9 is confirmed.

Result: done. `openai` 3.69.1. A plain union of four Pydantic models with a `Literal` `type` field produces `anyOf` (not `oneOf`) and works with `chat.completions.parse`: a request covering all four operation types came back correctly, in under 2 seconds, so the flat fallback is not needed. OpenRouter picked a different provider on each call, so requests set `require_parameters` to keep structured output guaranteed. 24 backend tests (1 live, skipped without key), 99% coverage. The live call also works from inside the container.

## Part 9: AI with the Kanban board

- [x] `POST /api/chat` with `{message, history}`; requires the session cookie
- [x] The system prompt includes the current board JSON and explains the allowed operations
- [x] Structured output schema (Pydantic, in the shape confirmed in Part 8): `{reply: string, operations: [...]}` where each operation is one of:
  - `create_card(column_id, title, details)` (always added at the end of the column)
  - `update_card(card_id, title, details)`
  - `move_card(card_id, column_id, position)`
  - `delete_card(card_id)`
- [x] Apply the operations with the same database functions as the board routes, in one transaction
- [x] Response: `{reply, board}`
- [x] Errors: an operation with an unknown id or another user's id returns 404 and nothing is applied (the transaction rolls back); an OpenRouter failure or a reply that does not match the schema returns 502. The chat shows an error in both cases (Part 10)
- [x] Update `backend/AGENTS.md`

Tests (OpenRouter mocked):
- One response with all four operation types is applied correctly
- A reply with no operations leaves the board unchanged
- An operation that references an unknown id or another user's card returns 404 and leaves the board unchanged
- An OpenRouter failure or a reply that does not match the schema returns 502
- The board JSON and history are included in the request sent to the model
- One live test (skipped without key): asking to create a card results in a new card

Success criteria: chat requests return a reply and correctly change the board; backend coverage stays about 80%.

Result: done. 33 backend tests (2 live, skipped without key), 99% coverage. `/api/chat` is also listed in the parametrized sign-in test. The model call runs outside the database transaction, and the operations are applied in a second one, so a bad id rolls back every operation in the response. A negative move position from the model is treated as 0. Checked by hand against a throwaway container (no volume): creating three cards, then moving, editing and deleting in one message, then a question that leaves the board unchanged; each reply took about 1 second.

## Part 10: AI chat sidebar

- [x] Collapsible sidebar on the right of the board, using the project color scheme
- [x] Message list (user and assistant), input and send button (purple), loading indicator while waiting
- [x] History kept in React state and sent with each message
- [x] When the response contains a board, the board on screen updates immediately
- [x] Error message in the chat when the request fails
- [x] Update `frontend/AGENTS.md`

Tests:
- Unit (fetch mocked): sending a message shows the reply and updates the board; history is sent on the next message; a failed request shows an error
- E2E (chat route mocked with Playwright route interception): send a message and see the board change
- Manual: real conversation that creates, edits, moves and deletes cards

Success criteria: the user can manage cards through the chat and sees the board update without reloading; frontend coverage stays about 80%.

Result: done. 14 unit tests (88% frontend coverage), 6 e2e tests, 31 backend tests (plus 2 live). The chat starts open and is toggled from the header; it stays mounted while hidden so the conversation is kept. A failed message goes back into the input and is left out of the history. The layout now fills the viewport (the board area scrolls, the chat input stays in view), and the minimum column width went from 240px to 200px so the five columns fit beside the chat on a 1440px screen. Checked in a browser against a throwaway container with the real model: creating three cards, moving and renaming, then deleting, with the board updating after each reply.

### Fix: concurrent first sign-ins (found in Part 10)

- [x] Root cause: `ensure_user` checked for the user and then inserted it. The new e2e file made three workers sign in at once on an empty database; two saw no user and the second insert failed with `UNIQUE constraint failed: users.username` (500). Reproduced with two connections: B checks while A's insert is uncommitted
- [x] Fix: insert with `ON CONFLICT (username) DO NOTHING` and only seed the board when a row was inserted; the SQLite write lock makes the second insert wait for the first transaction. The reproduction then passes with one user and one board
- [x] One unexplained failure: in the first e2e run of Part 10, a drag in `board changes persist after reload` did not land. It did not happen again in 15 full runs on fresh containers, so it is recorded here rather than fixed


### Fix: code review findings, High and Medium (see docs/code_review.md)

- [x] Card positions could repeat under concurrent writes. Root cause: Python's default transaction control only opens a transaction before the first write, so the reads that decide positions ran outside it. Reproduced on Python 3.15 with two connections: `[('B', 0), ('A', 0)]`. Fix: `connect()` starts every unit of work with `BEGIN IMMEDIATE`. Regression test: a unit of work blocks other writers from its first read (failed before the fix)
- [x] Failed board requests were silent and an unsaved drag stayed on screen. Fix: every change goes through one `save` helper that shows "Could not save your change." and reloads the board from the server. Unit test (failed delete) and e2e test (failed move goes back)
- [x] The start scripts published port 8000 on every interface, so anyone on the network could sign in with the hardcoded credentials. Fix: `-p 127.0.0.1:8000:8000` in both scripts and in the Playwright container
- [x] The AI path accepted empty card titles, and `PATCH /api/columns/{id}` accepted an empty title. Fix: `Field(min_length=1)` on the AI operation models and `ColumnUpdate`; the live structured output test still passes with the new schema. Tests: empty column title returns 422, a model reply with an empty title returns 502
- [x] Cards could not be moved with the keyboard. Fix: `KeyboardSensor` with `sortableKeyboardCoordinates`. Two problems found while testing, both confirmed before fixing: (1) with no activator node, Enter on a card's Edit button started a drag instead of opening the form (dnd-kit only skips keys from other elements when an activator node is set), so the card is now its own activator node; (2) the first ArrowRight stayed on the card's old position, because a keyboard drag has no pointer and `closestCorners` lets the card's old rect beat the tall target column (the same cause as the empty-column fix), so a keyboard drag now uses `rectIntersection`. E2E tests for both
- [x] Note for e2e tests: dnd-kit attaches the arrow key listener in a `setTimeout` after the pick up, so an arrow pressed in the same instant can be dropped (2 of 3 runs in a check). The keyboard test retries the arrow until the announcement changes

Result: backend 36 passed (2 live), 99% coverage; frontend 15 unit tests, 88% coverage; 9 e2e tests, passing in 3 separate runs on fresh containers.

### Redesign: minimal, Apple-inspired look

- [x] New color scheme in `AGENTS.md` (ink, muted, one blue accent, `#f5f5f7` surface, danger red), replacing yellow, purple and navy
- [x] Same structure and the same text, labels and test ids: header, board, five columns, chat sidebar. Added a "Board" heading above the columns and an empty state in the chat
- [x] Entrance animations (staggered columns, chat slide-in, message pop), disabled under `prefers-reduced-motion`
- [x] Two e2e failures caused by the redesign, both found by instrumenting the tests before fixing:
  - `board changes persist after reload` (3 of 3 runs): a hover slide (`translate-y`) on the card's Edit and Delete buttons made Playwright retry the click, and its retries scroll the element into view with other alignments, which scrolled the board sideways (the five columns overflow beside the chat at 1280px) until the dragged card was off screen. Fix: the buttons only fade in, as before
  - `moves a card with the keyboard` (4 of 5 runs, only when another test had moved a card into the same column): `scale-[1.03]` on the drag overlay. dnd-kit uses the overlay's rect for collisions, and the scale put its left edge about 3.6px left of the column's cards, so for ArrowRight (`rect.left > collisionRect.left`) the card above qualified and was the closest. Fix: no scale on the overlay
- [x] Kept the original horizontal geometry (320px chat, 24px padding, 16px gaps): dnd-kit's KeyboardSensor scrolls the board instead of moving the card when the target is past the middle of a scrollable board, and a wider chat put column 3 past it at 1280px
- [x] Lint, type check and 15 unit tests pass; 9 e2e tests pass in 6 runs in a row on fresh containers

### Cleanup: remove comments and refactor

- [x] Removed every comment and docstring from code, tests and config (kept shebangs and `/// <reference>` directives; `.gitignore` files untouched). The reasons behind non-obvious code stay in this plan and the `AGENTS.md` files
- [x] `moveCard` rewritten from 106 to 21 lines with the same behavior; new unit tests for moving down within a column and for unknown ids
- [x] `styles.tsx`: `fieldClass` and `solidButtonClass` replace a `className.replace()` in the chat and two copies of the primary button classes; the stroke `Icon` is shared by the card and the chat
- [x] `KanbanBoard`: the four handlers that only wrapped `save(api.x(...))` are inlined; the duplicate `active.id === over.id` check is left to `moveCard`
- [x] Backend: `ai.complete()` and its live test removed (only the test used it; `test_chat_creates_card` still checks the live API); `Operation` type for the AI operations, used by `chat.apply`
- [x] Bugs from `docs/code_review.md`: 7 (no result from the model or a missing key returned 500; now `OpenAIError`, so 502), 8 (a failed rename left the unsaved title in the input; the columns now remount when the board is reloaded after a failure), 9 (an unreachable server left a blank page or threw on sign in; now the sign in form and "Could not reach the server"). Each with a test that fails without the fix
- [x] Backend 35 passed (1 live skipped), 99% coverage; frontend 19 unit tests, 91% coverage; 9 e2e tests passing in 3 runs in a row

### Fix: cap chat history and message size (code review finding 10)

- [x] The backend rejects a chat `message` over 4000 characters and a `history` over 20 messages (422); `api.chat` sends only the last 20 messages and the chat input has `maxLength`
- [x] Tests: backend limits (at, and one past, each limit); frontend sends the last 20 messages after 12 rounds

### Fix: Docker image details (code review finding 13)

- [x] uv image pinned to `0.13.15` (the version the image already used); `**/coverage` added to `.dockerignore`
- [x] The app runs as the non-root user `app` (uid 1000), which owns `/app/data`, so new volumes and the e2e container work as before. The existing `pm-data` volume was owned by root and was given to `app` once (command in `docs/DATABASE.md`)
- [x] Checked: the process runs as `app` and can take the database write lock on the existing volume; sign in works; 9 e2e tests pass

### Update frontend dependencies (code review finding 12)

- [x] All minor and patch updates (Next.js 16.5.2, React 19.3.1, Tailwind CSS 4.3.5, Playwright 1.66), then each major on its own: `@types/node` 26 (the Node version of the Docker build), Vitest 5 with jest-dom 8 (jest-dom 8 requires Vitest 5; the setup and type references now use `@testing-library/jest-dom/vitest`), `@vitejs/plugin-react` 6, jsdom 31, TypeScript 6.0
- [x] Held back, both because the lint toolchain does not support them yet: ESLint 10 (it works, but `eslint-plugin-import`, `jsx-a11y` and `react` inside `eslint-config-next` declare ESLint 9 at most, so the dependency tree is invalid) and TypeScript 7 (`typescript-eslint` supports TypeScript below 6.1, so the range is `~6.0.3`)
- [x] Coverage reads 87% instead of 91% for the same code and tests: Vitest 5 measures it differently
- [x] After each step: lint, type check, unit tests and build; e2e tests after the minor updates and at the end

### Accounts and several boards per user

- [x] Accounts: `POST /api/register` (username 3 to 32 of letters, digits, `.`, `_`, `-`; password 8 to 128), scrypt password hashes from the standard library (no new dependency), sessions stored in SQLite for 30 days instead of in memory, so a restart no longer logs everyone out. The demo account `user` / `password` is created on startup
- [x] Several boards per user: list, create (with the 5 default columns), rename, delete (409 for the last board). Board routes move under `/api/boards/{id}` and the chat to `/api/boards/{id}/chat`. Column and card routes keep their paths and find their board through the id; a card cannot move to a column of another board
- [x] Migration instead of a volume reset: the database records its schema version in `PRAGMA user_version`, and startup migrates the MVP schema (adds the password hash for `password`, rebuilds `boards` without `UNIQUE` and with a title) in one transaction. Tested on a database built with the old schema. The existing `pm-data` volume keeps its board and cards
- [x] Frontend: Create account mode in the sign in form; `Workspace` with the board list sidebar (create inline, delete after a confirm, the open board marked with `aria-current`); the board title is editable in place (`EditableTitle`, shared with column titles); the chat toggle moved next to the board title
- [x] The e2e keyboard test waits until the card is over the target column. With the 208px sidebar, the board is narrower than its grid, so the first ArrowRight scrolls the board and the card lands over its own column; the old check ("no longer over the card itself") accepted that and dropped the card where it was. A second ArrowRight moves it, which is dnd-kit's normal behavior
- [x] Backend 61 passed (1 live skipped), 99% coverage; frontend 30 unit tests; 12 e2e tests passing twice in a row on fresh containers

### Priorities, due dates and WIP limits

- [x] Cards have a priority (`none`, `low`, `medium`, `high`) and an optional due date; columns have an optional WIP limit (1 to 99). Schema version 2, migrated in place from version 1 (and from 0, through both steps); tested from both versions
- [x] Card and column PATCH routes replace all their fields, like the card update already did, so the client always sends the full state; omitted fields go back to their defaults
- [x] UI: priority and due date in the card form; badges on the card (overdue in red, due today in orange, against the local date); the column count opens a WIP limit input and turns red over the limit, with "Over the WIP limit". The limit only warns: blocking a drop would get in the way more than it helps in a personal organizer
- [x] AI: create and update operations carry priority and due date; the prompt gives today's date with the weekday, so "due Friday" resolves to the right day. Root cause of a regression found with the live API: when the operations shared a base model, `type` came after the card fields in the JSON schema, and the model only ever produced moves and deletes (while its reply said the cards were added). With `type` first it chose correctly in every run. A test checks `type` is first in each operation
- [x] Backend 74 passed (2 live, run with the key), 99% coverage; frontend 40 unit tests, 91% coverage; 13 e2e tests

### Focus view and planning with AI

- [x] Focus: `GET /api/focus` returns the user's open cards (not in their board's last column) with a due date or high priority, across all boards, ordered by due date and then priority. The frontend groups them by the local date (Overdue, Today, Upcoming, High priority with no date), links each card to its board and marks it done by moving it to the last column. "Done" means the last column rather than a new flag, so the board stays the single source of truth
- [x] Plan with AI: `POST /api/boards/plan {goal}` asks the model for a `BoardPlan` (title, 5 to 12 ordered cards with priority and due date up to the goal's deadline, in the goal's language) and creates the board with the cards in Backlog in one transaction; nothing is created when the model fails (502). Checked against the live API in English and Portuguese, and with a live test
- [x] Backend 82 passed (3 live, run with the key), 99% coverage; frontend 49 unit tests, 92% coverage; 15 e2e tests

### Review of the accounts, cards and Focus work

Each defect was reproduced by a test that failed before the fix.

- [x] A failed board rename left the unsaved title in the heading (the same class of bug as code review finding 8 for columns). `onRename` now reports whether it saved; the title is applied only then, otherwise the title input remounts with the saved title
- [x] A WIP limit outside 1 to 99, or not a whole number, was sent to the backend, rejected with 422 and shown as "Could not save your change.". The input's own validation (`min`, `max`, integer `step`) now decides, and an invalid value closes the input without a request
- [x] Usernames were case sensitive, so `Ana` and `ana` could be two accounts. A unique index on `username COLLATE NOCASE` and a case-insensitive lookup make them one; checked on a copy of the real database, where the lookup uses the index
- [x] Expired sessions stayed in the table forever; creating a session now deletes them
- [x] Backend 84 passed (3 live skipped without the key), 99% coverage; frontend 53 unit tests, 92% coverage; 15 e2e tests

### End-to-end check on real data

- [x] Ran the current image on a copy of the real `pm-data` database (port 8002, separate volume, removed afterwards) with the API key: the version 0 database migrated with its board and cards, sign in ignored case, the chat set priority and due dates, Plan with AI built boards in English and Portuguese, and Focus listed cards from both boards
- [x] Focus was flooded after planning a long project: every dated card showed up, down to tasks months away. Focus now shows overdue, today and the next 7 days, plus high priority cards whatever their date; the rest stays on the board (`focusGroups`, tested across a month end)
- [x] The keyboard e2e test failed once. The trace showed the `/move` request with no response and the reload 53 ms after it: the test reloaded while the optimistic move was still saving. Drags in the e2e tests now wait for the `/move` response, which also covers two other tests with the same race
- [x] Later e2e failures lasted exactly as long as macOS sleeps on battery (521 s and 934 s in `pmset -g log`), at the second the requests stopped; not a code issue. 3 clean runs of 15 tests with the final code
- [ ] Open: one board planned from an English goal came back in Spanish (1 of 4 live plans; the other 3 matched the goal's language). Not measured further because the OpenRouter credits ran out (402), so the prompt is unchanged; measure with repeated live plans before changing it
- [x] Backend 84 passed (3 live), 99% coverage; frontend 54 unit tests, 92% coverage; 15 e2e tests
