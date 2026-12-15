import pytest
from fastapi.testclient import TestClient

from app import db
from app.main import app

DEMO = {"username": db.DEMO_USERNAME, "password": db.DEMO_PASSWORD}


def test_demo_account_session_flow(client):
    response = client.post("/api/login", json=DEMO)
    assert response.status_code == 200
    assert "session" in client.cookies

    assert client.get("/api/me").json() == {"username": "user"}

    assert client.post("/api/logout").status_code == 200
    assert client.get("/api/me").status_code == 401


def test_wrong_credentials(client):
    for credentials in [{**DEMO, "password": "wrong"}, {"username": "nobody", "password": "password"}]:
        response = client.post("/api/login", json=credentials)
        assert response.status_code == 401
    assert "session" not in client.cookies
    assert client.get("/api/me").status_code == 401


def test_register_signs_in_with_a_first_board(client):
    response = client.post("/api/register", json={"username": "ana", "password": "long-secret"})
    assert response.status_code == 201
    assert client.get("/api/me").json() == {"username": "ana"}
    assert [board["title"] for board in client.get("/api/boards").json()] == [db.DEFAULT_BOARD_TITLE]

    client.post("/api/logout")
    assert client.post("/api/login", json={"username": "ana", "password": "wrong-secret"}).status_code == 401
    assert client.post("/api/login", json={"username": "ana", "password": "long-secret"}).status_code == 200


def test_register_rejects_a_taken_username(client):
    response = client.post("/api/register", json={"username": "user", "password": "another-one"})
    assert response.status_code == 409


@pytest.mark.parametrize(
    "account",
    [
        {"username": "ab", "password": "long-secret"},
        {"username": "has space", "password": "long-secret"},
        {"username": "ana", "password": "short"},
    ],
)
def test_register_validates_input(client, account):
    assert client.post("/api/register", json=account).status_code == 422


def test_passwords_are_not_stored_in_plain_text(client):
    client.post("/api/register", json={"username": "ana", "password": "long-secret"})
    with db.connect() as conn:
        stored = db.find_user(conn, "ana")["password_hash"]
    assert "long-secret" not in stored
    assert stored.startswith("scrypt$")


def test_session_survives_restart(signed_in):
    token = signed_in.cookies["session"]
    with TestClient(app) as restarted:
        restarted.cookies.set("session", token)
        assert restarted.get("/api/me").json() == {"username": "user"}


def test_expired_session_is_rejected(signed_in):
    with db.connect() as conn:
        conn.execute("UPDATE sessions SET expires_at = datetime('now', '-1 minute')")
    assert signed_in.get("/api/me").status_code == 401


def test_signing_in_removes_expired_sessions(signed_in, client):
    with db.connect() as conn:
        conn.execute("UPDATE sessions SET expires_at = datetime('now', '-1 minute')")
    client.post("/api/login", json={"username": "user", "password": "password"})
    with db.connect() as conn:
        assert conn.execute("SELECT COUNT(*) FROM sessions WHERE expires_at <= datetime('now')").fetchone()[0] == 0
        assert conn.execute("SELECT COUNT(*) FROM sessions").fetchone()[0] == 1


def test_usernames_ignore_case(client):
    assert client.post("/api/register", json={"username": "Ana.Silva", "password": "long-secret"}).status_code == 201
    client.post("/api/logout")

    assert client.post("/api/register", json={"username": "ana.silva", "password": "other-secret"}).status_code == 409
    response = client.post("/api/login", json={"username": "ANA.SILVA", "password": "long-secret"})
    assert response.json() == {"username": "Ana.Silva"}
