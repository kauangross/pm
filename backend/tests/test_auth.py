from fastapi.testclient import TestClient

from app.main import app


def test_session_flow():
    client = TestClient(app)

    response = client.post("/api/login", json={"username": "user", "password": "password"})
    assert response.status_code == 200
    assert "session" in client.cookies

    assert client.get("/api/me").json() == {"username": "user"}

    assert client.post("/api/logout").status_code == 200
    assert client.get("/api/me").status_code == 401


def test_wrong_credentials():
    client = TestClient(app)

    response = client.post("/api/login", json={"username": "user", "password": "wrong"})
    assert response.status_code == 401
    assert "session" not in client.cookies
    assert client.get("/api/me").status_code == 401
