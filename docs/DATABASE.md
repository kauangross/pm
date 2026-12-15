# Database

SQLite, accessed with Python's standard `sqlite3` module. Normalized: one row per user, board, column and card.

## Schema

```sql
CREATE TABLE IF NOT EXISTS users (
    id         INTEGER PRIMARY KEY,
    username   TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS boards (
    id         INTEGER PRIMARY KEY,
    user_id    INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS columns (
    id       INTEGER PRIMARY KEY,
    board_id INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
    title    TEXT NOT NULL,
    position INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS cards (
    id        INTEGER PRIMARY KEY,
    column_id INTEGER NOT NULL REFERENCES columns(id) ON DELETE CASCADE,
    title     TEXT NOT NULL,
    details   TEXT NOT NULL DEFAULT '',
    position  INTEGER NOT NULL
);
```

Every connection runs `PRAGMA foreign_keys = ON` (SQLite has them off by default).

```
users 1──1 boards 1──n columns 1──n cards
```

- `boards.user_id` is `UNIQUE`: one board per user for the MVP. Dropping the constraint is all it takes to allow several boards later.
- `users` has no password column. Sign in stays hardcoded (`user` / `password`) for the MVP; a password hash column is added when real sign in is built.
- Sessions are not stored; they stay in memory (see `backend/app/auth.py`).

## Ordering

`position` is a 0-based index within the parent: columns within a board, cards within a column. Positions are kept contiguous (0, 1, 2, ...) by the backend, inside a transaction:

- Create: the card goes at the end (`position = number of cards in the column`).
- Move to `(column_id, position)`: close the gap in the source column (`position - 1` for cards after it), open a gap in the target column (`position + 1` for cards at or after the target position), then update the card. The target position is clamped to the column length.
- Delete: close the gap like a move.

Every unit of work starts with `BEGIN IMMEDIATE` (see `connect()` in `backend/app/db.py`), so it holds the write lock from its first read. Positions are read before they are written; without the lock, two overlapping requests could read the same count and put two cards at one position. Other requests wait for the lock (up to SQLite's default 5 second timeout).

There is no unique constraint on `(column_id, position)`, since rewriting positions would violate it in the middle of an update.

## Ownership

A card belongs to a user through `cards -> columns -> boards -> users`. Every query that reads or changes a column or card joins up to `boards.user_id` and filters by the signed-in user. A column or card that does not exist or belongs to another user returns 404.

## API shape

The API exposes ids as prefixed strings (`col-3`, `card-12`). The frontend drag and drop logic needs ids that are unique across columns and cards, and integer ids from two tables can clash. The backend strips the prefix when it reads an id from a request.

`GET /api/board` and every mutation return the board in the shape the frontend already uses:

```json
{
  "columns": [
    { "id": "col-1", "title": "Backlog", "cardIds": ["card-1", "card-2"] },
    { "id": "col-2", "title": "Discovery", "cardIds": [] }
  ],
  "cards": {
    "card-1": { "id": "card-1", "title": "Align roadmap themes", "details": "Draft quarterly themes." },
    "card-2": { "id": "card-2", "title": "Gather customer signals", "details": "" }
  }
}
```

Columns are ordered by `position`, and `cardIds` by card `position`.

## Seeding

On sign in, if the user has no row yet, the backend creates the user, their board and the 5 default columns in one transaction: Backlog, Discovery, In Progress, Review, Done (positions 0 to 4). The board starts without cards.

## Database file

- Path from the `DB_PATH` environment variable, default `data/pm.db` relative to the backend working directory, so `/app/data/pm.db` in the container.
- On startup the backend creates the folder and runs the `CREATE TABLE IF NOT EXISTS` statements, so a missing database is created and an existing one is left as is.
- `/app/data` is the `pm-data` Docker volume (see `scripts/start.sh`), so data survives container restarts and rebuilds. The app runs as the non-root user `app` (uid 1000), which owns `/app/data`. A volume created before that change is owned by root; give it to `app` once with `docker run --rm -u root -v pm-data:/app/data --entrypoint chown pm-app -R app /app/data`.
- Tests point `DB_PATH` at a temporary file per test.
- No migrations for the MVP. If the schema changes, reset the data with `docker volume rm pm-data`.
