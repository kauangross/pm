import sqlite3

from fastapi.testclient import TestClient

from app import db
from app.main import app

V0_SCHEMA = """
CREATE TABLE users (
    id         INTEGER PRIMARY KEY,
    username   TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE boards (
    id         INTEGER PRIMARY KEY,
    user_id    INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE columns (
    id       INTEGER PRIMARY KEY,
    board_id INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
    title    TEXT NOT NULL,
    position INTEGER NOT NULL
);
CREATE TABLE cards (
    id        INTEGER PRIMARY KEY,
    column_id INTEGER NOT NULL REFERENCES columns(id) ON DELETE CASCADE,
    title     TEXT NOT NULL,
    details   TEXT NOT NULL DEFAULT '',
    position  INTEGER NOT NULL
);
INSERT INTO users (id, username) VALUES (1, 'user');
INSERT INTO boards (id, user_id) VALUES (7, 1);
INSERT INTO columns (id, board_id, title, position) VALUES (3, 7, 'Ideas', 0);
INSERT INTO cards (id, column_id, title, details, position) VALUES (5, 3, 'Old card', 'Kept', 0);
"""


def test_v0_database_is_migrated_without_losing_data(temp_db):
    temp_db.parent.mkdir(parents=True)
    legacy = sqlite3.connect(temp_db)
    legacy.executescript(V0_SCHEMA)
    legacy.close()

    with TestClient(app) as client:
        assert client.post("/api/login", json={"username": "user", "password": "password"}).status_code == 200
        assert client.get("/api/boards").json() == [{"id": "board-7", "title": db.DEFAULT_BOARD_TITLE}]
        board = client.get("/api/boards/board-7").json()
        assert board["columns"] == [{"id": "col-3", "title": "Ideas", "cardIds": ["card-5"]}]
        assert board["cards"]["card-5"] == {"id": "card-5", "title": "Old card", "details": "Kept"}

        assert len(client.post("/api/boards", json={"title": "Second"}).json()) == 2

    with db.connect() as conn:
        assert conn.execute("PRAGMA user_version").fetchone()[0] == db.SCHEMA_VERSION
        assert conn.execute("PRAGMA foreign_key_check").fetchall() == []


def test_startup_is_idempotent(temp_db):
    with TestClient(app):
        pass
    with TestClient(app) as client:
        client.post("/api/login", json={"username": "user", "password": "password"})
        assert len(client.get("/api/boards").json()) == 1
