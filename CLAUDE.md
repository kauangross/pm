# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

`AGENTS.md` (root) holds the brief, coding standards and color scheme; follow it. Each area has its own `AGENTS.md` (`frontend/`, `backend/`, `scripts/`) describing its code, and `docs/DATABASE.md` describes the schema. Keep these documents accurate when you change the code they describe. `docs/PLAN.md` records the decisions and the history of the build.

## Commands

Run the app (Docker, http://localhost:8000, sign in with `user` / `password`; needs `OPENROUTER_API_KEY` in `.env`):

```bash
scripts/start.sh     # builds the pm-app image, runs it with the pm-data volume
scripts/stop.sh
```

Backend tests. uv is not installed on this machine, so run them in a uv container from the project root:

```bash
docker run --rm -v "$PWD/backend:/app" -w /app --env-file .env -e UV_PROJECT_ENVIRONMENT=/tmp/venv \
  ghcr.io/astral-sh/uv:python3.15-trixie-slim uv run pytest --cov=app
# single test: replace the last part with e.g. uv run pytest tests/test_board.py::test_name
```

With uv installed: `cd backend && uv run pytest --cov=app`. Live OpenRouter tests in `tests/test_ai.py` are skipped when `OPENROUTER_API_KEY` is not set (drop `--env-file .env` to skip them).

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

E2E tests build the image and run a separate `pm-e2e` container on port 8001 with no volume, so every run starts from an empty database and real data is untouched. The chat e2e test intercepts `/api/chat` in Playwright, since that container has no API key.

`npm run dev` has no proxy to the backend (the frontend uses relative `/api` URLs), so the app as a whole is exercised through Docker.

## Architecture

One Docker container: the Dockerfile builds the Next.js static export (`frontend/out`) and copies it into `backend/static`, which FastAPI mounts at `/` after the `/api` routers. Locally and in tests `static/` does not exist (`check_dir=False`).

Request flow:

- Auth (`backend/app/auth.py`): hardcoded credentials, in-memory sessions keyed by an HTTP-only `session` cookie, so a server restart logs everyone out. First sign in creates the user, their board and the 5 fixed columns. The `current_user` dependency protects board and chat routes.
- Board (`board.py` -> `db.py`): every route is a thin wrapper over a `db.py` function and returns the full board. `db.connect()` is one transaction per call, started with `BEGIN IMMEDIATE` so it holds the write lock from its first read (positions are read before they are written); every query joins up to `boards.user_id` so ids from another user give 404. Card `position` values are kept contiguous by the backend on create, move and delete.
- IDs: the API uses prefixed string ids (`col-3`, `card-12`) because the frontend's drag and drop needs ids unique across columns and cards; the backend strips the prefix.
- AI chat (`chat.py` -> `ai.py`): reads the board, calls OpenRouter (`openai/gpt-oss-120b`, low reasoning effort, `openai` SDK) outside any transaction with the board JSON and the client-sent history, and gets a structured `ChatResult` (reply plus create/update/move/delete operations). The operations are then applied in a single transaction: a bad id gives 404 and nothing is applied; a model failure or schema mismatch gives 502. Chat history lives only in frontend state.
- Frontend: `App.tsx` checks `/api/me`, then shows `LoginForm` or `KanbanBoard`. All API calls are in `src/lib/api.ts`; every mutation and chat response returns the full `BoardData`, which simply replaces client state (a 401 reloads the page). Drag and drop (`@dnd-kit`) applies the move optimistically using the pure `moveCard` in `src/lib/kanban.ts`, then saves it.

## Testing conventions

From `docs/PLAN.md`: test behavior through public interfaces (HTTP routes via `TestClient`, rendered UI), not internals. Only OpenRouter is mocked (`test_chat.py` replaces `ai.client` with a fake; frontend unit tests mock `fetch` with fixtures in `src/test/api.ts`). Backend `conftest.py` points `db.DB_PATH` at a temporary file per test and provides `client`, `signed_in` and `other_user` fixtures. Aim for about 80% coverage without filler tests. Components expose `data-testid` (`column-<id>`, `card-<id>`) and accessible labels that tests rely on.

## Database

SQLite at `DB_PATH` (default `data/pm.db`, `/app/data/pm.db` on the `pm-data` volume in Docker). Tables are created on startup with `CREATE TABLE IF NOT EXISTS`; there are no migrations, so after a schema change reset with `docker volume rm pm-data`.
