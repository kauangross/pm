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
