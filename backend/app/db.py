import os
import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

from fastapi import HTTPException

DB_PATH = Path(os.environ.get("DB_PATH", "data/pm.db"))

DEFAULT_COLUMNS = ["Backlog", "Discovery", "In Progress", "Review", "Done"]

SCHEMA = """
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
"""


def init_db() -> None:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    with connect() as conn:
        conn.executescript(SCHEMA)


@contextmanager
def connect() -> Iterator[sqlite3.Connection]:
    """One connection per unit of work: commits on success, rolls back on error.

    BEGIN IMMEDIATE takes the write lock before the first read, so the positions a
    unit of work reads cannot change before it commits; other requests wait.
    """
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
    """'card-12' -> 12. Anything else is treated as an id that does not exist."""
    number = value.removeprefix(f"{prefix}-")
    if number == value or not number.isdigit():
        raise not_found()
    return int(number)


def ensure_user(conn: sqlite3.Connection, username: str) -> None:
    """Create the user, their board and the default columns on first sign in."""
    # A repeat sign in inserts nothing, so the board is only seeded once
    inserted = conn.execute(
        "INSERT INTO users (username) VALUES (?) ON CONFLICT (username) DO NOTHING", (username,)
    )
    if inserted.rowcount == 0:
        return
    user_id = inserted.lastrowid
    board_id = conn.execute("INSERT INTO boards (user_id) VALUES (?)", (user_id,)).lastrowid
    conn.executemany(
        "INSERT INTO columns (board_id, title, position) VALUES (?, ?, ?)",
        [(board_id, title, position) for position, title in enumerate(DEFAULT_COLUMNS)],
    )


def get_board_id(conn: sqlite3.Connection, username: str) -> int:
    row = conn.execute(
        "SELECT boards.id FROM boards JOIN users ON users.id = boards.user_id WHERE username = ?",
        (username,),
    ).fetchone()
    if row is None:
        raise not_found()
    return row["id"]


def get_board(conn: sqlite3.Connection, board_id: int) -> dict:
    columns = conn.execute(
        "SELECT id, title FROM columns WHERE board_id = ? ORDER BY position", (board_id,)
    ).fetchall()
    cards = conn.execute(
        """SELECT cards.id, cards.column_id, cards.title, cards.details FROM cards
           JOIN columns ON columns.id = cards.column_id
           WHERE columns.board_id = ? ORDER BY cards.position""",
        (board_id,),
    ).fetchall()
    return {
        "columns": [
            {
                "id": f"col-{column['id']}",
                "title": column["title"],
                "cardIds": [f"card-{card['id']}" for card in cards if card["column_id"] == column["id"]],
            }
            for column in columns
        ],
        "cards": {
            f"card-{card['id']}": {
                "id": f"card-{card['id']}",
                "title": card["title"],
                "details": card["details"],
            }
            for card in cards
        },
    }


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


def rename_column(conn: sqlite3.Connection, board_id: int, column_id: int, title: str) -> None:
    _check_column(conn, board_id, column_id)
    conn.execute("UPDATE columns SET title = ? WHERE id = ?", (title, column_id))


def create_card(
    conn: sqlite3.Connection, board_id: int, column_id: int, title: str, details: str
) -> int:
    _check_column(conn, board_id, column_id)
    (count,) = conn.execute("SELECT COUNT(*) FROM cards WHERE column_id = ?", (column_id,)).fetchone()
    return conn.execute(
        "INSERT INTO cards (column_id, title, details, position) VALUES (?, ?, ?, ?)",
        (column_id, title, details, count),
    ).lastrowid


def update_card(
    conn: sqlite3.Connection, board_id: int, card_id: int, title: str, details: str
) -> None:
    _get_card(conn, board_id, card_id)
    conn.execute("UPDATE cards SET title = ?, details = ? WHERE id = ?", (title, details, card_id))


def move_card(
    conn: sqlite3.Connection, board_id: int, card_id: int, column_id: int, position: int
) -> None:
    """Move a card to `position` (0-based, clamped) in the target column."""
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
