# Project plan

Each part ends with tests and success criteria. The agent checks off substeps as they are completed. Parts marked "user sign-off" stop until the user approves.

## Decisions

- Frontend: the existing Next.js app, built as a static export (`output: "export"`) and served by FastAPI at `/`. The frontend calls the backend with relative `/api/...` URLs.
- Backend: FastAPI in `backend/`, managed with uv, single Docker container, port 8000.
- Auth: hardcoded credentials `user` / `password`. A successful `POST /api/login` sets an HTTP-only session cookie. Sessions are kept in memory, so restarting the server logs users out.
- Database: SQLite with a normalized schema (users, boards, columns, cards). The file is created if missing and lives in a Docker volume so data survives restarts.
- Board API: every mutation returns the full board in the same shape the frontend already uses (`BoardData`), so the frontend just replaces its state.
- Cards can be created, edited (title and details), moved and deleted. Columns are fixed (5) and can only be renamed, by the user only.
- AI: OpenRouter, model `openai/gpt-oss-120b`, via the `openai` Python SDK. The AI can create, edit, move and delete cards. It cannot rename or otherwise change columns.
- Chat history is kept only in the frontend and sent with each request. It is not stored in the database.

## Testing approach

Target: about 80% line coverage of application code (frontend `src/`, backend `app/`), where it can be reached with meaningful tests. Coverage is a check on what we may have missed, not a goal in itself, and it is not enforced as a failing threshold.

- Each test covers a behavior a user or API client relies on, or a real risk: auth, ownership between users, card ordering, data persistence, applying AI operations
- Test through public interfaces (rendered UI, HTTP routes), not internal details or mocks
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
- Manual: `scripts/start.sh`, open http://localhost:8000, page shows the API response; `scripts/stop.sh` stops it

Success criteria: one command starts the container, the static page and the API both respond, one command stops it.

## Part 3: Add in Frontend

- [x] Set `output: "export"` in `next.config.ts`; confirm `npm run build` produces `frontend/out/`
- [x] Multi-stage Dockerfile: Node stage builds the frontend, Python stage copies `out/` into the static directory served by FastAPI
- [x] Remove the placeholder page from Part 2
- [x] Add card editing: an "Edit" button on each card opens an inline form (title, details) with Save and Cancel; Save updates the card
- [x] Unit tests (Vitest) for card editing, including cancel leaving the card unchanged
- [x] Point Playwright at the container (`baseURL` http://127.0.0.1:8000, run after `scripts/start.sh`)
- [x] Playwright e2e for editing a card; existing e2e tests pass against the container

Tests:
- `npm run test:unit` passes
- `npm run test:e2e` passes against the running container

Success criteria: http://localhost:8000 shows the Kanban demo from the container, and cards can be edited.

## Part 4: Fake user sign in

- [x] Backend: `POST /api/login` (checks `user` / `password`, sets session cookie, 401 otherwise), `POST /api/logout` (clears it), `GET /api/me` (returns username or 401)
- [x] Frontend: on load, call `/api/me`; show a login form when not signed in, the board when signed in
- [x] Login form shows an error on bad credentials
- [x] Log out button in the board header returns to the login form
- [x] Coverage setup: scope Vitest coverage to `src/` (excluding test files); add `pytest-cov` to the backend dev dependencies

Tests:
- Backend: session flow (login sets cookie, `/api/me` returns the user, logout, `/api/me` returns 401); wrong credentials return 401 without a cookie
- Unit (fetch mocked): wrong credentials show an error; correct credentials show the board
- E2E: wrong password shows an error; sign in, reload stays signed in, log out returns to the login form

Success criteria: the board is only visible after signing in, logout works, and coverage is measured for both frontend and backend.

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
- Parametrized: card routes return 404 for a card that belongs to another user (ownership is the real risk; unknown ids follow the same code path)
- Move within a column and across columns keeps positions contiguous; delete closes the gap

Success criteria: all backend tests pass, backend coverage is about 80% (or gaps explained), and board changes persist across container restarts.

## Part 7: Frontend + Backend

- [ ] Small API client module in `frontend/src/lib/api.ts`
- [ ] Board loads from `GET /api/board` after sign in
- [ ] Rename, add, edit, move and delete call the API and replace the board with the response
- [ ] Column rename saves on blur or Enter, not on every keystroke
- [ ] Remove `initialData` from the frontend

Tests:
- Update the existing unit tests to mock fetch: the board renders what the API returns, and each action sends the right request and renders the returned board
- Unit: column rename sends one request on blur, not one per keystroke
- E2E: one flow that adds, edits, moves and deletes cards and renames a column, then reloads and checks everything persisted
- Manual: data survives `scripts/stop.sh` followed by `scripts/start.sh`

Success criteria: the board is persistent per user, every existing feature still works, and frontend coverage is about 80% (or gaps explained).

## Part 8: AI connectivity

- [ ] Add the `openai` package; client with base URL `https://openrouter.ai/api/v1` and `OPENROUTER_API_KEY` from the environment
- [ ] `backend/app/ai.py` with a function that sends messages to `openai/gpt-oss-120b` and returns the reply
- [ ] Temporary check: ask "What is 2+2?" and confirm the answer contains 4
- [ ] Confirm that the model accepts `response_format` with a JSON schema on OpenRouter (provider routing with `require_parameters` if needed), since Part 9 depends on it

Tests:
- pytest connectivity test for "2+2", skipped when `OPENROUTER_API_KEY` is not set
- The call works from inside the container

Success criteria: a real response from the model is received inside the container.

## Part 9: AI with the Kanban board

- [ ] `POST /api/chat` with `{message, history}`; requires the session cookie
- [ ] The system prompt includes the current board JSON and explains the allowed operations
- [ ] Structured output schema (Pydantic): `{reply: string, operations: [...]}` where each operation is one of:
  - `create_card(column_id, title, details)`
  - `update_card(card_id, title, details)`
  - `move_card(card_id, column_id, position)`
  - `delete_card(card_id)`
- [ ] Apply the operations with the same database functions as the board routes, in one transaction
- [ ] Response: `{reply, board}`

Tests (OpenRouter mocked):
- One response with all four operation types is applied correctly
- A reply with no operations leaves the board unchanged
- An operation that references an unknown id or another user's card fails the whole request and leaves the board unchanged
- The board JSON and history are included in the request sent to the model
- One live test (skipped without key): asking to create a card results in a new card

Success criteria: chat requests return a reply and correctly change the board; backend coverage stays about 80%.

## Part 10: AI chat sidebar

- [ ] Collapsible sidebar on the right of the board, using the project color scheme
- [ ] Message list (user and assistant), input and send button (purple), loading indicator while waiting
- [ ] History kept in React state and sent with each message
- [ ] When the response contains a board, the board on screen updates immediately
- [ ] Error message in the chat when the request fails

Tests:
- Unit (fetch mocked): sending a message shows the reply and updates the board; history is sent on the next message; a failed request shows an error
- E2E (chat route mocked with Playwright route interception): send a message and see the board change
- Manual: real conversation that creates, edits, moves and deletes cards

Success criteria: the user can manage cards through the chat and sees the board update without reloading; frontend coverage stays about 80%.
