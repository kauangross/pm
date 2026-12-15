# Backend

FastAPI app managed with uv (Python 3.15). Runs in Docker on port 8000.

## Structure

- `app/main.py` - FastAPI app. API routes live under `/api`; the static frontend in `static/` is mounted at `/` (mounted last so API routes take precedence)
- `app/auth.py` - register, sign in and log out; sessions are random tokens stored in the `sessions` table (30 days) and sent in an HTTP-only `session` cookie, so they survive restarts. `current_user` returns the signed-in `db.User` for protected routes. Usernames ignore case (`Ana` and `ana` are the same account; the stored spelling is kept). Creating a session deletes expired ones
- `app/security.py` - password hashing with the standard library (`hashlib.scrypt`, random salt, stored as `scrypt$salt$digest`) and constant-time verification
- `app/db.py` - SQLite schema and the migration from the first schema (on startup, by `PRAGMA user_version`), `connect()` (one transaction per call, started with `BEGIN IMMEDIATE` so it holds the write lock from its first read), users and sessions, boards (list, create with the default columns, rename, delete; a user keeps at least one) and the board contents (read, rename column, create, update, move and delete card). `check_board`, `column_board` and `card_board` resolve an id to the user's board or raise 404; the content operations are then scoped to that board. See `docs/DATABASE.md`
- `app/board.py` - board, column and card routes; thin wrappers around `db.py`. Board list routes return the list, the others return the full board
- `app/ai.py` - OpenRouter client (`openai` SDK, `OPENROUTER_API_KEY` from the environment) for `openai/gpt-oss-120b` with low reasoning effort. `plan_changes(board, history, message)` sends the system prompt (allowed operations plus the board JSON), the history and the message, and returns a `ChatResult` (`reply` and a list of `Operation`: `CreateCard`, `UpdateCard`, `MoveCard`, `DeleteCard`) via structured output. Create and update carry the title, details, priority and due date. The prompt includes today's date with the weekday, so the model can resolve "tomorrow" or "Friday". Each operation must declare `type` as its first field: with `type` after the card fields (for example inherited from a shared base model), the model never chose create or update, and returned only moves and deletes while its reply claimed the cards were added (checked against the live API); `test_operation_type_comes_first` guards this. Card titles must not be empty, as in the board routes; a reply with an empty title fails to parse (502). An empty result from the model (a refusal) or a missing key raises `OpenAIError`, so the chat route answers 502. `plan_board(goal)` returns a `BoardPlan` (`title`, and `cards` with title, details, priority and due date): 5 to 12 cards in the order to do them, due dates spread up to the goal's deadline, in the goal's language. Requests set `provider.require_parameters` so OpenRouter only routes to providers that support structured output
- `app/chat.py` - AI routes. Chat for one board: reads the board, calls `plan_changes` outside any transaction, then applies the operations with the `db.py` functions in one transaction. Plan: calls `plan_board(goal)`, then creates the board with its cards in Backlog in one transaction. Both answer 502 when the model fails (`ask_model`)
- `static/` - not in the repo; the Docker build copies the Next.js static export (`frontend/out`) here. Mounted with `check_dir=False` so the app and tests run without it
- `tests/` - pytest tests using FastAPI `TestClient`; `conftest.py` points `DB_PATH` at a temporary file per test and provides `client`, `signed_in` (the demo account), `board_id` (its first board) and `other_user`. `test_migration.py` builds a database with the first schema and checks that startup migrates it without losing data. `test_chat.py` replaces `ai.client` with a fake that records requests; live OpenRouter tests are in `test_ai.py`

## Routes

- `GET /api/health` - returns `{"status": "ok"}`
- `POST /api/register` - `{username, password}`; username 3 to 32 letters, digits, `.`, `_` or `-`, password 8 to 128 characters (422 otherwise). Creates the user with one board and signs them in (201); 409 if the username is taken
- `POST /api/login` - `{username, password}`; sets the session cookie, 401 on wrong credentials
- `POST /api/logout` - ends the session and clears the cookie
- `GET /api/me` - `{username}` of the signed-in user, 401 otherwise
- `GET /api/boards` - the user's boards, `[{id, title}]` in creation order
- `POST /api/boards` - `{title}` (1 to 80 characters); creates a board with the 5 default columns, returns the list (201)
- `POST /api/boards/plan` - `{goal}` (1 to 1000 characters); the AI plans a board (title and cards in Backlog), returns the list (201) with the new board last; 502 if the model fails, and then nothing is created
- `GET /api/focus` - the user's open cards (not in their board's last column) that have a due date or high priority, across all boards: `[{id, title, details, priority, dueDate, boardId, boardTitle, columnTitle, doneColumnId}]`, ordered by due date (undated last), then priority. Moving a card to `doneColumnId` completes it. The frontend decides what is urgent by the local date (see `focusGroups`)
- `GET /api/boards/{id}` - the full board
- `PATCH /api/boards/{id}` - `{title}`; returns the list
- `DELETE /api/boards/{id}` - deletes the board and its cards, returns the list; 409 for the user's last board
- `PATCH /api/columns/{id}` - `{title, wip_limit?}`; title not empty, `wip_limit` 1 to 99 or null (no limit). Replaces both, so send the current limit when renaming
- `POST /api/cards` - `{column_id, title, details?, priority?, due_date?}`; adds at the end of the column. `priority` is `none` (default), `low`, `medium` or `high`; `due_date` is `YYYY-MM-DD` or null
- `PATCH /api/cards/{id}` - `{title, details?, priority?, due_date?}`; replaces all of them, so omitted fields go back to their defaults
- `POST /api/cards/{id}/move` - `{column_id, position}`; 0-based position in the target column, clamped to its length
- `DELETE /api/cards/{id}`
- `POST /api/boards/{id}/chat` - `{message, history?: [{role: "user" | "assistant", content}]}`; returns `{reply, board}`. 422 if `message` is over 4000 characters or `history` has over 20 messages. 404 if an operation from the model uses a bad id (including a card on another board; nothing is applied), 502 if the model call fails, returns no result, or its reply does not match the schema

Board routes require the session cookie (401 otherwise), take prefixed ids (`col-3`, `card-12`), return 404 for ids that do not exist or belong to another user, and return the full board: `{id, title, columns: [{id, title, wipLimit, cardIds}], cards: {id: {id, title, details, priority, dueDate}}}`. A card can only move to a column of its own board.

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
