# Database

SQLite, accessed with Python's standard `sqlite3` module. Normalized: one row per user, board, column and card.

## Schema

```sql
CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY,
    username      TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at    TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS sessions (
    token      TEXT PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS boards (
    id         INTEGER PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title      TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS columns (
    id        INTEGER PRIMARY KEY,
    board_id  INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
    title     TEXT NOT NULL,
    position  INTEGER NOT NULL,
    wip_limit INTEGER
);

CREATE TABLE IF NOT EXISTS cards (
    id        INTEGER PRIMARY KEY,
    column_id INTEGER NOT NULL REFERENCES columns(id) ON DELETE CASCADE,
    title     TEXT NOT NULL,
    details   TEXT NOT NULL DEFAULT '',
    position  INTEGER NOT NULL,
    priority  TEXT NOT NULL DEFAULT 'none',
    due_date  TEXT
);
```

Every connection runs `PRAGMA foreign_keys = ON` (SQLite has them off by default).

```
users 1──n boards 1──n columns 1──n cards
users 1──n sessions
```

- `password_hash` is `scrypt$<salt>$<digest>` in hex (`backend/app/security.py`); passwords are never stored.
- A session is a random token (the `session` cookie) valid for 30 days. Log out deletes it; an expired one is rejected and removed the next time anyone signs in. Sessions survive restarts.
- `users_username_nocase` is a unique index on `username COLLATE NOCASE`: usernames are unique ignoring case, and sign in looks them up the same way. It is created with `IF NOT EXISTS` on every startup, so it needs no migration step.
- `cards.priority` is `none`, `low`, `medium` or `high`; `cards.due_date` is an ISO date (`YYYY-MM-DD`) or NULL. Both are validated by the API, not by SQLite.
- `columns.wip_limit` (1 to 99, or NULL for none) is a soft limit: the UI warns when a column holds more cards, but nothing is refused.
- A user always keeps at least one board: deleting the last one returns 409. Deleting a board removes its columns and cards (cascade).

## Ordering

`position` is a 0-based index within the parent: columns within a board, cards within a column. Positions are kept contiguous (0, 1, 2, ...) by the backend, inside a transaction:

- Create: the card goes at the end (`position = number of cards in the column`).
- Move to `(column_id, position)`: close the gap in the source column (`position - 1` for cards after it), open a gap in the target column (`position + 1` for cards at or after the target position), then update the card. The target position is clamped to the column length.
- Delete: close the gap like a move.

Every unit of work starts with `BEGIN IMMEDIATE` (see `connect()` in `backend/app/db.py`), so it holds the write lock from its first read. Positions are read before they are written; without the lock, two overlapping requests could read the same count and put two cards at one position. Other requests wait for the lock (up to SQLite's default 5 second timeout).

There is no unique constraint on `(column_id, position)`, since rewriting positions would violate it in the middle of an update.

## Ownership

A card belongs to a user through `cards -> columns -> boards -> users`. Every query that reads or changes a board, column or card joins up to `boards.user_id` and filters by the signed-in user. One that does not exist or belongs to another user returns 404. The Focus query (`focus_cards`) filters by `boards.user_id` the same way; a card is open while it is not in its board's last column (highest `position`). A move checks that the target column is on the card's board, so cards cannot move between boards.

## API shape

The API exposes ids as prefixed strings (`board-1`, `col-3`, `card-12`). The frontend drag and drop logic needs ids that are unique across columns and cards, and integer ids from two tables can clash. The backend strips the prefix when it reads an id from a request.

`GET /api/boards/{id}` and every column, card and chat change return the board in the shape the frontend uses:

```json
{
  "id": "board-1",
  "title": "My board",
  "columns": [
    { "id": "col-1", "title": "Backlog", "wipLimit": null, "cardIds": ["card-1", "card-2"] },
    { "id": "col-2", "title": "Discovery", "wipLimit": 3, "cardIds": [] }
  ],
  "cards": {
    "card-1": { "id": "card-1", "title": "Align roadmap themes", "details": "Draft quarterly themes.", "priority": "high", "dueDate": "2027-01-31" },
    "card-2": { "id": "card-2", "title": "Gather customer signals", "details": "", "priority": "none", "dueDate": null }
  }
}
```

Columns are ordered by `position`, and `cardIds` by card `position`.

Board list routes (`GET`, `POST`, `PATCH` and `DELETE` on `/api/boards`) return `[{"id": "board-1", "title": "My board"}]`, in creation order.

## Seeding

Registering creates the user and a first board, "My board". Every new board gets the 5 default columns: Backlog, Discovery, In Progress, Review, Done (positions 0 to 4), and starts without cards. On startup the demo account `user` / `password` is created if it does not exist.

## Migrations

The schema version is kept in `PRAGMA user_version`. On startup, in one transaction, `init_db()` migrates an older database, then runs the `CREATE TABLE IF NOT EXISTS` statements and sets the version.

- Version 0 (the MVP: one board per user, `boards.user_id UNIQUE`, no passwords, sessions in memory) to 1: adds `users.password_hash` and sets it to the hash of `password` (the only password the MVP accepted), and rebuilds `boards` without `UNIQUE` and with a `title` ("My board"), keeping the ids. SQLite cannot drop a constraint, so the table is copied, dropped and renamed; this connection keeps foreign keys off, so dropping the old table does not cascade to columns and cards.
- Version 1 to 2: adds `columns.wip_limit` (NULL), `cards.priority` (`none`) and `cards.due_date` (NULL).

Migrations run in order from the stored version (`MIGRATIONS[version:]` in `db.py`), so a database at any older version is brought up to date.

## Database file

- Path from the `DB_PATH` environment variable, default `data/pm.db` relative to the backend working directory, so `/app/data/pm.db` in the container.
- On startup the backend creates the folder and the database if they are missing, and migrates an existing one (see Migrations).
- `/app/data` is the `pm-data` Docker volume (see `scripts/start.sh`), so data survives container restarts and rebuilds. The app runs as the non-root user `app` (uid 1000), which owns `/app/data`. A volume created before that change is owned by root; give it to `app` once with `docker run --rm -u root -v pm-data:/app/data --entrypoint chown pm-app -R app /app/data`.
- Tests point `DB_PATH` at a temporary file per test.
- A schema change bumps `SCHEMA_VERSION` in `backend/app/db.py` and adds a migration step with a test in `backend/tests/test_migration.py`.
