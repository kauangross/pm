# Backend

FastAPI app managed with uv (Python 3.15). Runs in Docker on port 8000.

## Structure

- `app/main.py` - FastAPI app. API routes live under `/api`; the static frontend in `static/` is mounted at `/` (mounted last so API routes take precedence)
- `app/auth.py` - hardcoded sign in (`user` / `password`), in-memory sessions keyed by an HTTP-only `session` cookie, and the `current_user` dependency for protected routes. Sign in creates the user's board on first use
- `app/db.py` - SQLite schema (created on startup), `connect()` (one transaction per call, started with `BEGIN IMMEDIATE` so it holds the write lock from its first read), seeding, and the board operations (read, rename column, create, update, move and delete card). Every operation is scoped to a board id and raises 404 for ids outside it. See `docs/DATABASE.md`
- `app/board.py` - board routes; thin wrappers around `db.py` that return the full board
- `app/ai.py` - OpenRouter client (`openai` SDK, `OPENROUTER_API_KEY` from the environment) for `openai/gpt-oss-120b` with low reasoning effort. `plan_changes(board, history, message)` sends the system prompt (allowed operations plus the board JSON), the history and the message, and returns a `ChatResult` (`reply` and a list of `Operation`: `CreateCard`, `UpdateCard`, `MoveCard`, `DeleteCard`) via structured output. Card titles must not be empty, as in the board routes; a reply with an empty title fails to parse (502). An empty result from the model (a refusal) or a missing key raises `OpenAIError`, so the chat route answers 502. Requests set `provider.require_parameters` so OpenRouter only routes to providers that support structured output
- `app/chat.py` - chat route: reads the board, calls `plan_changes` outside any transaction, then applies the operations with the `db.py` functions in one transaction
- `static/` - not in the repo; the Docker build copies the Next.js static export (`frontend/out`) here. Mounted with `check_dir=False` so the app and tests run without it
- `tests/` - pytest tests using FastAPI `TestClient`; `conftest.py` points `DB_PATH` at a temporary file per test. `test_chat.py` replaces `ai.client` with a fake that records requests; live OpenRouter tests are in `test_ai.py`

## Routes

- `GET /api/health` - returns `{"status": "ok"}`
- `POST /api/login` - `{username, password}`; sets the session cookie, 401 on wrong credentials
- `POST /api/logout` - ends the session and clears the cookie
- `GET /api/me` - `{username}` of the signed-in user, 401 otherwise
- `GET /api/board` - the signed-in user's board
- `PATCH /api/columns/{id}` - `{title}` (not empty)
- `POST /api/cards` - `{column_id, title, details?}`; adds at the end of the column
- `PATCH /api/cards/{id}` - `{title, details?}`
- `POST /api/cards/{id}/move` - `{column_id, position}`; 0-based position in the target column, clamped to its length
- `DELETE /api/cards/{id}`
- `POST /api/chat` - `{message, history?: [{role: "user" | "assistant", content}]}`; returns `{reply, board}`. 422 if `message` is over 4000 characters or `history` has over 20 messages. 404 if an operation from the model uses a bad id (nothing is applied), 502 if the model call fails, returns no result, or its reply does not match the schema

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
