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
    # `with` runs the app lifespan, which creates the database
    with TestClient(app) as client:
        yield client


@pytest.fixture
def signed_in(client):
    client.post("/api/login", json={"username": "user", "password": "password"})
    return client


@pytest.fixture
def other_user():
    """Another user's column and card, created directly in the database."""
    with db.connect() as conn:
        db.ensure_user(conn, "other")
        board_id = db.get_board_id(conn, "other")
        column_id = conn.execute(
            "SELECT id FROM columns WHERE board_id = ? ORDER BY position", (board_id,)
        ).fetchone()["id"]
        card_id = db.create_card(conn, board_id, column_id, "Private", "")
    return f"col-{column_id}", f"card-{card_id}"
