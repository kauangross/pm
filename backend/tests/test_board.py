import sqlite3

import pytest
from fastapi.testclient import TestClient

from app import db
from app.main import app


def column_ids(client) -> list[str]:
    return [column["id"] for column in client.get("/api/board").json()["columns"]]


def add_cards(client, column_id: str, *titles: str) -> list[str]:
    for title in titles:
        board = client.post("/api/cards", json={"column_id": column_id, "title": title}).json()
    column = next(c for c in board["columns"] if c["id"] == column_id)
    return column["cardIds"][-len(titles):]


def card_ids_in(board: dict, column_id: str) -> list[str]:
    return next(c for c in board["columns"] if c["id"] == column_id)["cardIds"]


def stored_positions(column_id: str) -> list[int]:
    with db.connect() as conn:
        rows = conn.execute(
            "SELECT position FROM cards WHERE column_id = ? ORDER BY position",
            (db.parse_id(column_id, "col"),),
        ).fetchall()
    return [row["position"] for row in rows]


def test_new_database_gets_default_board(temp_db, signed_in):
    assert temp_db.exists()
    board = signed_in.get("/api/board").json()
    assert [column["title"] for column in board["columns"]] == db.DEFAULT_COLUMNS
    assert board["cards"] == {}


def test_rename_column(signed_in):
    column_id = column_ids(signed_in)[0]
    board = signed_in.patch(f"/api/columns/{column_id}", json={"title": "Ideas"}).json()
    assert board["columns"][0]["title"] == "Ideas"


def test_create_and_update_card(signed_in):
    column_id = column_ids(signed_in)[0]
    first, second = add_cards(signed_in, column_id, "First", "Second")

    board = signed_in.patch(
        f"/api/cards/{second}", json={"title": "Renamed", "details": "Notes"}
    ).json()
    assert card_ids_in(board, column_id) == [first, second]
    assert board["cards"][second] == {"id": second, "title": "Renamed", "details": "Notes"}
    assert board["cards"][first]["details"] == ""


def test_move_card_within_column(signed_in):
    column_id = column_ids(signed_in)[0]
    a, b, c = add_cards(signed_in, column_id, "A", "B", "C")

    board = signed_in.post(f"/api/cards/{a}/move", json={"column_id": column_id, "position": 2}).json()
    assert card_ids_in(board, column_id) == [b, c, a]

    board = signed_in.post(f"/api/cards/{c}/move", json={"column_id": column_id, "position": 0}).json()
    assert card_ids_in(board, column_id) == [c, b, a]
    assert stored_positions(column_id) == [0, 1, 2]


def test_move_card_across_columns(signed_in):
    source, target = column_ids(signed_in)[:2]
    a, b = add_cards(signed_in, source, "A", "B")
    (c,) = add_cards(signed_in, target, "C")

    board = signed_in.post(f"/api/cards/{a}/move", json={"column_id": target, "position": 0}).json()
    assert card_ids_in(board, source) == [b]
    assert card_ids_in(board, target) == [a, c]

    # A position past the end is clamped to the end
    board = signed_in.post(f"/api/cards/{b}/move", json={"column_id": target, "position": 99}).json()
    assert card_ids_in(board, source) == []
    assert card_ids_in(board, target) == [a, c, b]
    assert stored_positions(target) == [0, 1, 2]


def test_delete_card_closes_gap(signed_in):
    column_id = column_ids(signed_in)[0]
    a, b, c = add_cards(signed_in, column_id, "A", "B", "C")

    board = signed_in.delete(f"/api/cards/{b}").json()
    assert card_ids_in(board, column_id) == [a, c]
    assert b not in board["cards"]
    assert stored_positions(column_id) == [0, 1]

    # A new card goes after the remaining ones
    (d,) = add_cards(signed_in, column_id, "D")
    assert stored_positions(column_id) == [0, 1, 2]
    assert card_ids_in(signed_in.get("/api/board").json(), column_id) == [a, c, d]


def test_rename_column_rejects_empty_title(signed_in):
    column_id = column_ids(signed_in)[0]
    assert signed_in.patch(f"/api/columns/{column_id}", json={"title": ""}).status_code == 422


def test_unit_of_work_holds_write_lock_from_first_read(signed_in):
    # Positions are read before they are written, so no other request may commit in
    # between: two overlapping creates would otherwise put two cards at one position
    with db.connect() as conn:
        db.get_board_id(conn, "user")
        other = sqlite3.connect(db.DB_PATH, timeout=0)
        with pytest.raises(sqlite3.OperationalError, match="locked"):
            other.execute("INSERT INTO users (username) VALUES ('other')")
        other.close()


@pytest.mark.parametrize(
    ("method", "path", "body"),
    [
        ("GET", "/api/board", None),
        ("PATCH", "/api/columns/col-1", {"title": "X"}),
        ("POST", "/api/cards", {"column_id": "col-1", "title": "X"}),
        ("PATCH", "/api/cards/card-1", {"title": "X"}),
        ("POST", "/api/cards/card-1/move", {"column_id": "col-1", "position": 0}),
        ("DELETE", "/api/cards/card-1", None),
        ("POST", "/api/chat", {"message": "Hi"}),
    ],
)
def test_board_routes_require_sign_in(client, method, path, body):
    assert client.request(method, path, json=body).status_code == 401


@pytest.mark.parametrize(
    ("method", "path", "body"),
    [
        ("PATCH", "/api/columns/{other_column}", {"title": "X"}),
        ("POST", "/api/cards", {"column_id": "{other_column}", "title": "X"}),
        ("PATCH", "/api/cards/{other_card}", {"title": "X"}),
        ("POST", "/api/cards/{other_card}/move", {"column_id": "{own_column}", "position": 0}),
        ("POST", "/api/cards/{own_card}/move", {"column_id": "{other_column}", "position": 0}),
        ("DELETE", "/api/cards/{other_card}", None),
        ("DELETE", "/api/cards/card-abc", None),
    ],
)
def test_other_users_data_returns_404(signed_in, other_user, method, path, body):
    own_column = column_ids(signed_in)[0]
    (own_card,) = add_cards(signed_in, own_column, "Mine")
    ids = {
        "other_column": other_user[0],
        "other_card": other_user[1],
        "own_column": own_column,
        "own_card": own_card,
    }
    body = {key: str(value).format(**ids) for key, value in body.items()} if body else None

    response = signed_in.request(method, path.format(**ids), json=body)
    assert response.status_code == 404

    with db.connect() as conn:
        other_board = db.get_board(conn, db.get_board_id(conn, "other"))
    assert other_board["columns"][0]["title"] == "Backlog"
    assert other_board["cards"][other_user[1]]["title"] == "Private"
    assert card_ids_in(other_board, other_user[0]) == [other_user[1]]


def test_data_persists_across_restart(signed_in):
    column_id = column_ids(signed_in)[0]
    (card_id,) = add_cards(signed_in, column_id, "Keep me")

    with TestClient(app) as restarted:
        restarted.post("/api/login", json={"username": "user", "password": "password"})
        board = restarted.get("/api/board").json()
    assert board["cards"][card_id]["title"] == "Keep me"
