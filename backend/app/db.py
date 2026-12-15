import os
import secrets
import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import date
from pathlib import Path
from typing import Literal, NamedTuple

from fastapi import HTTPException

from app.security import hash_password

DB_PATH = Path(os.environ.get("DB_PATH", "data/pm.db"))

DEFAULT_COLUMNS = ["Backlog", "Discovery", "In Progress", "Review", "Done"]
DEFAULT_BOARD_TITLE = "My board"
DEMO_USERNAME = "user"
DEMO_PASSWORD = "password"
SESSION_DAYS = 30
SCHEMA_VERSION = 2
Priority = Literal["none", "low", "medium", "high"]

BOARDS_TABLE = """
CREATE TABLE IF NOT EXISTS {name} (
    id         INTEGER PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title      TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
"""

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY,
    username      TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at    TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS users_username_nocase ON users (username COLLATE NOCASE);

CREATE TABLE IF NOT EXISTS sessions (
    token      TEXT PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL
);
""" + BOARDS_TABLE.format(name="boards") + """
CREATE TABLE IF NOT EXISTS columns (
    id       INTEGER PRIMARY KEY,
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
"""


class User(NamedTuple):
    id: int
    username: str


def _migrate_from_v0(conn: sqlite3.Connection) -> None:
    conn.execute("ALTER TABLE users ADD COLUMN password_hash TEXT NOT NULL DEFAULT ''")
    conn.execute("UPDATE users SET password_hash = ?", (hash_password(DEMO_PASSWORD),))
    conn.execute(BOARDS_TABLE.format(name="boards_v1"))
    conn.execute(
        "INSERT INTO boards_v1 (id, user_id, title, created_at) SELECT id, user_id, ?, created_at FROM boards",
        (DEFAULT_BOARD_TITLE,),
    )
    conn.execute("DROP TABLE boards")
    conn.execute("ALTER TABLE boards_v1 RENAME TO boards")


def _migrate_from_v1(conn: sqlite3.Connection) -> None:
    conn.execute("ALTER TABLE columns ADD COLUMN wip_limit INTEGER")
    conn.execute("ALTER TABLE cards ADD COLUMN priority TEXT NOT NULL DEFAULT 'none'")
    conn.execute("ALTER TABLE cards ADD COLUMN due_date TEXT")


MIGRATIONS = [_migrate_from_v0, _migrate_from_v1]


def init_db() -> None:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH, autocommit=True)
    conn.row_factory = sqlite3.Row
    try:
        conn.execute("BEGIN IMMEDIATE")
        (version,) = conn.execute("PRAGMA user_version").fetchone()
        has_tables = conn.execute("SELECT 1 FROM sqlite_master WHERE name = 'users'").fetchone()
        if has_tables:
            for migrate in MIGRATIONS[version:]:
                migrate(conn)
        conn.executescript(SCHEMA)
        conn.execute(f"PRAGMA user_version = {SCHEMA_VERSION}")
        create_user(conn, DEMO_USERNAME, DEMO_PASSWORD)
        conn.execute("COMMIT")
    except BaseException:
        conn.execute("ROLLBACK")
        raise
    finally:
        conn.close()


@contextmanager
def connect() -> Iterator[sqlite3.Connection]:
    conn = sqlite3.connect(DB_PATH, autocommit=True)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    try:
        conn.execute("BEGIN IMMEDIATE")
        try:
            yield conn
        except BaseException:
            conn.execute("ROLLBACK")
            raise
        conn.execute("COMMIT")
    finally:
        conn.close()


def not_found() -> HTTPException:
    return HTTPException(status_code=404, detail="Not found")


def parse_id(value: str, prefix: str) -> int:
    number = value.removeprefix(f"{prefix}-")
    if number == value or not number.isdigit():
        raise not_found()
    return int(number)


def create_user(conn: sqlite3.Connection, username: str, password: str) -> User | None:
    row = conn.execute(
        "INSERT INTO users (username, password_hash) VALUES (?, ?) ON CONFLICT DO NOTHING RETURNING id",
        (username, hash_password(password)),
    ).fetchone()
    if row is None:
        return None
    create_board(conn, row["id"], DEFAULT_BOARD_TITLE)
    return User(row["id"], username)


def find_user(conn: sqlite3.Connection, username: str) -> sqlite3.Row | None:
    return conn.execute(
        "SELECT id, username, password_hash FROM users WHERE username = ? COLLATE NOCASE", (username,)
    ).fetchone()


def create_session(conn: sqlite3.Connection, user_id: int) -> str:
    token = secrets.token_urlsafe(32)
    conn.execute("DELETE FROM sessions WHERE expires_at <= datetime('now')")
    conn.execute(
        "INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, datetime('now', ?))",
        (token, user_id, f"+{SESSION_DAYS} days"),
    )
    return token


def session_user(conn: sqlite3.Connection, token: str) -> User | None:
    row = conn.execute(
        """SELECT users.id, users.username FROM sessions JOIN users ON users.id = sessions.user_id
           WHERE token = ? AND expires_at > datetime('now')""",
        (token,),
    ).fetchone()
    return User(row["id"], row["username"]) if row else None


def delete_session(conn: sqlite3.Connection, token: str) -> None:
    conn.execute("DELETE FROM sessions WHERE token = ?", (token,))


def list_boards(conn: sqlite3.Connection, user_id: int) -> list[dict]:
    rows = conn.execute(
        "SELECT id, title FROM boards WHERE user_id = ? ORDER BY id", (user_id,)
    ).fetchall()
    return [{"id": f"board-{row['id']}", "title": row["title"]} for row in rows]


def create_board(
    conn: sqlite3.Connection, user_id: int, title: str, columns: list[str] = DEFAULT_COLUMNS
) -> int:
    board_id = conn.execute(
        "INSERT INTO boards (user_id, title) VALUES (?, ?)", (user_id, title)
    ).lastrowid
    conn.executemany(
        "INSERT INTO columns (board_id, title, position) VALUES (?, ?, ?)",
        [(board_id, column, position) for position, column in enumerate(columns)],
    )
    return board_id


def check_board(conn: sqlite3.Connection, user_id: int, board_id: int) -> int:
    if not conn.execute(
        "SELECT 1 FROM boards WHERE id = ? AND user_id = ?", (board_id, user_id)
    ).fetchone():
        raise not_found()
    return board_id


def rename_board(conn: sqlite3.Connection, user_id: int, board_id: int, title: str) -> None:
    check_board(conn, user_id, board_id)
    conn.execute("UPDATE boards SET title = ? WHERE id = ?", (title, board_id))


def delete_board(conn: sqlite3.Connection, user_id: int, board_id: int) -> None:
    check_board(conn, user_id, board_id)
    (count,) = conn.execute("SELECT COUNT(*) FROM boards WHERE user_id = ?", (user_id,)).fetchone()
    if count == 1:
        raise HTTPException(status_code=409, detail="A user keeps at least one board")
    conn.execute("DELETE FROM boards WHERE id = ?", (board_id,))


def column_board(conn: sqlite3.Connection, user_id: int, column_id: int) -> int:
    row = conn.execute(
        """SELECT boards.id FROM columns JOIN boards ON boards.id = columns.board_id
           WHERE columns.id = ? AND boards.user_id = ?""",
        (column_id, user_id),
    ).fetchone()
    if row is None:
        raise not_found()
    return row["id"]


def card_board(conn: sqlite3.Connection, user_id: int, card_id: int) -> int:
    row = conn.execute(
        """SELECT boards.id FROM cards JOIN columns ON columns.id = cards.column_id
           JOIN boards ON boards.id = columns.board_id
           WHERE cards.id = ? AND boards.user_id = ?""",
        (card_id, user_id),
    ).fetchone()
    if row is None:
        raise not_found()
    return row["id"]


def get_board(conn: sqlite3.Connection, board_id: int) -> dict:
    (title,) = conn.execute("SELECT title FROM boards WHERE id = ?", (board_id,)).fetchone()
    columns = conn.execute(
        "SELECT id, title, wip_limit FROM columns WHERE board_id = ? ORDER BY position", (board_id,)
    ).fetchall()
    cards = conn.execute(
        """SELECT cards.id, cards.column_id, cards.title, cards.details, cards.priority, cards.due_date
           FROM cards
           JOIN columns ON columns.id = cards.column_id
           WHERE columns.board_id = ? ORDER BY cards.position""",
        (board_id,),
    ).fetchall()
    return {
        "id": f"board-{board_id}",
        "title": title,
        "columns": [
            {
                "id": f"col-{column['id']}",
                "title": column["title"],
                "wipLimit": column["wip_limit"],
                "cardIds": [f"card-{card['id']}" for card in cards if card["column_id"] == column["id"]],
            }
            for column in columns
        ],
        "cards": {
            f"card-{card['id']}": {
                "id": f"card-{card['id']}",
                "title": card["title"],
                "details": card["details"],
                "priority": card["priority"],
                "dueDate": card["due_date"],
            }
            for card in cards
        },
    }
def focus_cards(conn: sqlite3.Connection, user_id: int) -> list[dict]:
    rows = conn.execute(
        """WITH done AS (
               SELECT board_id, id FROM columns AS c
               WHERE position = (SELECT MAX(position) FROM columns WHERE board_id = c.board_id)
           )
           SELECT cards.id, cards.title, cards.details, cards.priority, cards.due_date,
                  boards.id AS board_id, boards.title AS board_title,
                  columns.title AS column_title, done.id AS done_column_id
           FROM cards
           JOIN columns ON columns.id = cards.column_id
           JOIN boards ON boards.id = columns.board_id
           JOIN done ON done.board_id = boards.id
           WHERE boards.user_id = ? AND columns.id != done.id
             AND (cards.due_date IS NOT NULL OR cards.priority = 'high')
           ORDER BY cards.due_date IS NULL, cards.due_date,
                    CASE cards.priority WHEN 'high' THEN 0 WHEN 'medium' THEN 1 WHEN 'low' THEN 2 ELSE 3 END,
                    cards.id""",
        (user_id,),
    ).fetchall()
    return [
        {
            "id": f"card-{row['id']}",
            "title": row["title"],
            "details": row["details"],
            "priority": row["priority"],
            "dueDate": row["due_date"],
            "boardId": f"board-{row['board_id']}",
            "boardTitle": row["board_title"],
            "columnTitle": row["column_title"],
            "doneColumnId": f"col-{row['done_column_id']}",
        }
        for row in rows
    ]


def _check_column(conn: sqlite3.Connection, board_id: int, column_id: int) -> None:
    if not conn.execute(
        "SELECT 1 FROM columns WHERE id = ? AND board_id = ?", (column_id, board_id)
    ).fetchone():
        raise not_found()


def _get_card(conn: sqlite3.Connection, board_id: int, card_id: int) -> sqlite3.Row:
    card = conn.execute(
        """SELECT cards.column_id, cards.position FROM cards
           JOIN columns ON columns.id = cards.column_id
           WHERE cards.id = ? AND columns.board_id = ?""",
        (card_id, board_id),
    ).fetchone()
    if card is None:
        raise not_found()
    return card


def _close_gap(conn: sqlite3.Connection, column_id: int, position: int) -> None:
    conn.execute(
        "UPDATE cards SET position = position - 1 WHERE column_id = ? AND position > ?",
        (column_id, position),
    )


def update_column(
    conn: sqlite3.Connection, board_id: int, column_id: int, title: str, wip_limit: int | None
) -> None:
    _check_column(conn, board_id, column_id)
    conn.execute(
        "UPDATE columns SET title = ?, wip_limit = ? WHERE id = ?", (title, wip_limit, column_id)
    )


class CardFields(NamedTuple):
    title: str
    details: str = ""
    priority: Priority = "none"
    due_date: date | None = None


def create_card(conn: sqlite3.Connection, board_id: int, column_id: int, card: CardFields) -> int:
    _check_column(conn, board_id, column_id)
    (count,) = conn.execute("SELECT COUNT(*) FROM cards WHERE column_id = ?", (column_id,)).fetchone()
    return conn.execute(
        """INSERT INTO cards (column_id, title, details, priority, due_date, position)
           VALUES (?, ?, ?, ?, ?, ?)""",
        (column_id, card.title, card.details, card.priority, _iso(card.due_date), count),
    ).lastrowid


def update_card(conn: sqlite3.Connection, board_id: int, card_id: int, card: CardFields) -> None:
    _get_card(conn, board_id, card_id)
    conn.execute(
        "UPDATE cards SET title = ?, details = ?, priority = ?, due_date = ? WHERE id = ?",
        (card.title, card.details, card.priority, _iso(card.due_date), card_id),
    )


def _iso(day: date | None) -> str | None:
    return day.isoformat() if day else None


def move_card(
    conn: sqlite3.Connection, board_id: int, card_id: int, column_id: int, position: int
) -> None:
    card = _get_card(conn, board_id, card_id)
    _check_column(conn, board_id, column_id)
    _close_gap(conn, card["column_id"], card["position"])
    (count,) = conn.execute(
        "SELECT COUNT(*) FROM cards WHERE column_id = ? AND id != ?", (column_id, card_id)
    ).fetchone()
    position = min(position, count)
    conn.execute(
        "UPDATE cards SET position = position + 1 WHERE column_id = ? AND position >= ? AND id != ?",
        (column_id, position, card_id),
    )
    conn.execute(
        "UPDATE cards SET column_id = ?, position = ? WHERE id = ?", (column_id, position, card_id)
    )


def delete_card(conn: sqlite3.Connection, board_id: int, card_id: int) -> None:
    card = _get_card(conn, board_id, card_id)
    conn.execute("DELETE FROM cards WHERE id = ?", (card_id,))
    _close_gap(conn, card["column_id"], card["position"])
