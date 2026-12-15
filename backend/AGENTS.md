# Backend

FastAPI app managed with uv (Python 3.15). Runs in Docker on port 8000.

## Structure

- `app/main.py` - FastAPI app. API routes live under `/api`; the static frontend in `static/` is mounted at `/` (mounted last so API routes take precedence)
- `app/auth.py` - hardcoded sign in (`user` / `password`), in-memory sessions keyed by an HTTP-only `session` cookie, and the `current_user` dependency for protected routes. Sign in creates the user's board on first use
- `app/db.py` - SQLite schema (created on startup), `connect()` (one transaction per call), seeding, and the board operations (read, rename column, create, update, move and delete card). Every operation is scoped to a board id and raises 404 for ids outside it. See `docs/DATABASE.md`
- `app/board.py` - board routes; thin wrappers around `db.py` that return the full board
- `app/ai.py` - OpenRouter client (`openai` SDK, `OPENROUTER_API_KEY` from the environment) and `complete(messages)`, which calls `openai/gpt-oss-120b` with low reasoning effort. Requests set `provider.require_parameters` so OpenRouter only routes to providers that support structured output
- `static/` - not in the repo; the Docker build copies the Next.js static export (`frontend/out`) here. Mounted with `check_dir=False` so the app and tests run without it
- `tests/` - pytest tests using FastAPI `TestClient`; `conftest.py` points `DB_PATH` at a temporary file per test

## Routes

- `GET /api/health` - returns `{"status": "ok"}`
- `POST /api/login` - `{username, password}`; sets the session cookie, 401 on wrong credentials
- `POST /api/logout` - ends the session and clears the cookie
- `GET /api/me` - `{username}` of the signed-in user, 401 otherwise
- `GET /api/board` - the signed-in user's board
- `PATCH /api/columns/{id}` - `{title}`
- `POST /api/cards` - `{column_id, title, details?}`; adds at the end of the column
- `PATCH /api/cards/{id}` - `{title, details?}`
- `POST /api/cards/{id}/move` - `{column_id, position}`; 0-based position in the target column, clamped to its length
- `DELETE /api/cards/{id}`

Board routes require the session cookie (401 otherwise), take prefixed ids (`col-3`, `card-12`), return 404 for ids that do not exist or belong to another user, and return the full board: `{columns: [{id, title, cardIds}], cards: {id: {id, title, details}}}`.

## Database

SQLite file at `DB_PATH` (default `data/pm.db`, so `/app/data/pm.db` in the container, on the `pm-data` volume).

## Tests

With uv installed locally:

```bash
cd backend && uv run pytest --cov=app
```

Without uv, in a container (from the project root):

```bash
docker run --rm -v "$PWD/backend:/app" -w /app --env-file .env -e UV_PROJECT_ENVIRONMENT=/tmp/venv ghcr.io/astral-sh/uv:python3.15-trixie-slim uv run pytest --cov=app
```

Tests that call OpenRouter are skipped when `OPENROUTER_API_KEY` is not set.
