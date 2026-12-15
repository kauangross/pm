# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

`AGENTS.md` (root) holds the brief, coding standards and color scheme; follow it. Each area has its own `AGENTS.md` (`frontend/`, `backend/`, `scripts/`) describing its code, and `docs/DATABASE.md` describes the schema. Keep these documents accurate when you change the code they describe. `docs/PLAN.md` records the decisions and the history of the build.

## Commands

Run the app (Docker, http://localhost:8000, sign in with the demo account `user` / `password` or create an account; needs `OPENROUTER_API_KEY` in `.env`):

```bash
scripts/start.sh     # builds the pm-app image, runs it with the pm-data volume
scripts/stop.sh
```

Backend tests (from `backend/`; `uv sync` creates `backend/.venv`, which the editor also uses):

```bash
uv run pytest --cov=app
uv run pytest tests/test_board.py::test_name     # single test
```

Live OpenRouter tests in `tests/test_ai.py` are skipped when `OPENROUTER_API_KEY` is not set; to run them, export the key from `.env` first. Without uv, run the tests in a container (command in `backend/AGENTS.md`).

Frontend (from `frontend/`):

```bash
npm run lint
npm run build                              # static export to out/
npm run test:unit                          # Vitest
npx vitest run src/lib/kanban.test.ts      # single unit test file (-t "name" to filter)
npx vitest run --coverage
npm run test:e2e                           # Playwright; requires Docker
npx playwright test tests/kanban.spec.ts   # single e2e file
```

E2E tests build the image and run a separate `pm-e2e` container on port 8001 with no volume, so every run starts from an empty database and real data is untouched. The chat e2e test intercepts `/api/boards/*/chat` in Playwright, since that container has no API key.

`npm run dev` has no proxy to the backend (the frontend uses relative `/api` URLs), so the app as a whole is exercised through Docker.

## Architecture

One Docker container (uv image pinned, app runs as the non-root user `app`): the Dockerfile builds the Next.js static export (`frontend/out`) and copies it into `backend/static`, which FastAPI mounts at `/` after the `/api` routers. Locally and in tests `static/` does not exist (`check_dir=False`).

Request flow:

- Auth (`backend/app/auth.py`): registration and sign in with scrypt password hashes (`security.py`); sessions are tokens in the `sessions` table behind an HTTP-only `session` cookie. Registering creates the user and a first board with the 5 fixed columns; the demo account is created on startup. The `current_user` dependency protects board and chat routes.
- Schema: `db.init_db()` migrates older databases on startup using `PRAGMA user_version` (see `docs/DATABASE.md`); a schema change adds a migration step and a test in `tests/test_migration.py`.
- Board (`board.py` -> `db.py`): a user has several boards. Every route is a thin wrapper over a `db.py` function; board list routes return `[{id, title}]`, the others the full board. Column and card routes find their board through the id (`column_board`, `card_board`). `db.connect()` is one transaction per call, started with `BEGIN IMMEDIATE` so it holds the write lock from its first read (positions are read before they are written); every query joins up to `boards.user_id` so ids from another user give 404, and a card cannot move to another board. Card `position` values are kept contiguous by the backend on create, move and delete.
- IDs: the API uses prefixed string ids (`board-1`, `col-3`, `card-12`) because the frontend's drag and drop needs ids unique across columns and cards; the backend strips the prefix.
- AI chat (`chat.py` -> `ai.py`, `POST /api/boards/{id}/chat`): reads the board, calls OpenRouter (`openai/gpt-oss-120b`, low reasoning effort, `openai` SDK) outside any transaction with the board JSON and the client-sent history, and gets a structured `ChatResult` (reply plus create/update/move/delete operations). The operations are then applied in a single transaction: a bad id gives 404 and nothing is applied; a model failure, empty result or schema mismatch gives 502. Chat history lives only in frontend state.
- Focus and planning: `GET /api/focus` (`db.focus_cards`) returns urgent open cards across all boards; a card is done once it is in its board's last column. `POST /api/boards/plan` asks the model for a `BoardPlan` and creates the board in one transaction.
- Frontend: `App.tsx` checks `/api/me`, then shows `LoginForm` (sign in or create account) or `Workspace` (board list sidebar, renders `<KanbanBoard key={boardId}>`). All API calls are in `src/lib/api.ts`; every mutation and chat response returns the full `BoardData`, which simply replaces client state (a 401 reloads the page). Drag and drop (`@dnd-kit`) applies the move optimistically using the pure `moveCard` in `src/lib/kanban.ts`, then saves it.

## Testing conventions

From `docs/PLAN.md`: test behavior through public interfaces (HTTP routes via `TestClient`, rendered UI), not internals. Only OpenRouter is mocked (`test_chat.py` replaces `ai.client` with a fake; frontend unit tests mock `fetch` with fixtures in `src/test/api.ts`). Backend `conftest.py` points `db.DB_PATH` at a temporary file per test and provides `client`, `signed_in` and `other_user` fixtures. Aim for about 80% coverage without filler tests. Components expose `data-testid` (`column-<id>`, `card-<id>`) and accessible labels that tests rely on.

## Database

SQLite at `DB_PATH` (default `data/pm.db`, `/app/data/pm.db` on the `pm-data` volume in Docker). Tables are created on startup and older databases are migrated in place (`PRAGMA user_version`), so existing data is kept across schema changes.
