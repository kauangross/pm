import pytest
from fastapi.testclient import TestClient

from app import db
from app.main import app


@pytest.fixture(autouse=True)
def temp_db(tmp_path, monkeypatch):
    path = tmp_path / "data" / "pm.db"
    monkeypatch.setattr(db, "DB_PATH", path)
    return path


@pytest.fixture
def client():
    with TestClient(app) as client:
        yield client


@pytest.fixture
def signed_in(client):
    client.post("/api/login", json={"username": db.DEMO_USERNAME, "password": db.DEMO_PASSWORD})
    return client


@pytest.fixture
def board_id(signed_in) -> str:
    return signed_in.get("/api/boards").json()[0]["id"]


@pytest.fixture
def other_user(client):
    with db.connect() as conn:
        user = db.create_user(conn, "other", "other-password")
        board = conn.execute("SELECT id FROM boards WHERE user_id = ?", (user.id,)).fetchone()["id"]
        column_id = conn.execute(
            "SELECT id FROM columns WHERE board_id = ? ORDER BY position", (board,)
        ).fetchone()["id"]
        card_id = db.create_card(conn, board, column_id, db.CardFields("Private"))
    return f"board-{board}", f"col-{column_id}", f"card-{card_id}"
