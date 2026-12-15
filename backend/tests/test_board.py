import sqlite3

import pytest

from app import db


def column_ids(client, board_id: str) -> list[str]:
    return [column["id"] for column in client.get(f"/api/boards/{board_id}").json()["columns"]]


def add_cards(client, column_id: str, *titles: str) -> list[str]:
    for title in titles:
        board = client.post("/api/cards", json={"column_id": column_id, "title": title}).json()
    return card_ids_in(board, column_id)[-len(titles):]


def card_ids_in(board: dict, column_id: str) -> list[str]:
    return next(c for c in board["columns"] if c["id"] == column_id)["cardIds"]


def stored_positions(column_id: str) -> list[int]:
    with db.connect() as conn:
        rows = conn.execute(
            "SELECT position FROM cards WHERE column_id = ? ORDER BY position",
            (db.parse_id(column_id, "col"),),
        ).fetchall()
    return [row["position"] for row in rows]


def test_new_account_board_has_default_columns(temp_db, signed_in, board_id):
    assert temp_db.exists()
    board = signed_in.get(f"/api/boards/{board_id}").json()
    assert board["id"] == board_id
    assert board["title"] == db.DEFAULT_BOARD_TITLE
    assert [column["title"] for column in board["columns"]] == db.DEFAULT_COLUMNS
    assert board["cards"] == {}


def test_create_rename_and_delete_boards(signed_in, board_id):
    boards = signed_in.post("/api/boards", json={"title": "Launch"}).json()
    assert [board["title"] for board in boards] == [db.DEFAULT_BOARD_TITLE, "Launch"]
    launch = boards[1]["id"]
    assert len(column_ids(signed_in, launch)) == len(db.DEFAULT_COLUMNS)

    boards = signed_in.patch(f"/api/boards/{launch}", json={"title": "Launch v2"}).json()
    assert boards[1] == {"id": launch, "title": "Launch v2"}

    assert signed_in.delete(f"/api/boards/{launch}").json() == [boards[0]]
    assert signed_in.get(f"/api/boards/{launch}").status_code == 404


def test_cards_stay_on_their_board(signed_in, board_id):
    other = signed_in.post("/api/boards", json={"title": "Side"}).json()[1]["id"]
    (card,) = add_cards(signed_in, column_ids(signed_in, board_id)[0], "Main card")

    assert signed_in.get(f"/api/boards/{other}").json()["cards"] == {}
    response = signed_in.post(f"/api/cards/{card}/move", json={"column_id": column_ids(signed_in, other)[0], "position": 0})
    assert response.status_code == 404


def test_last_board_cannot_be_deleted(signed_in, board_id):
    assert signed_in.delete(f"/api/boards/{board_id}").status_code == 409
    assert signed_in.get(f"/api/boards/{board_id}").status_code == 200


def test_board_title_is_validated(signed_in, board_id):
    assert signed_in.post("/api/boards", json={"title": ""}).status_code == 422
    assert signed_in.patch(f"/api/boards/{board_id}", json={"title": "x" * 81}).status_code == 422


def test_rename_column(signed_in, board_id):
    column_id = column_ids(signed_in, board_id)[0]
    board = signed_in.patch(f"/api/columns/{column_id}", json={"title": "Ideas"}).json()
    assert board["columns"][0]["title"] == "Ideas"


def test_set_and_clear_wip_limit(signed_in, board_id):
    column_id = column_ids(signed_in, board_id)[2]
    board = signed_in.patch(f"/api/columns/{column_id}", json={"title": "Doing", "wip_limit": 3}).json()
    assert board["columns"][2] == {"id": column_id, "title": "Doing", "wipLimit": 3, "cardIds": []}

    board = signed_in.patch(f"/api/columns/{column_id}", json={"title": "Doing"}).json()
    assert board["columns"][2]["wipLimit"] is None


def test_wip_limit_is_not_enforced(signed_in, board_id):
    column_id = column_ids(signed_in, board_id)[0]
    signed_in.patch(f"/api/columns/{column_id}", json={"title": "Backlog", "wip_limit": 1})
    assert len(add_cards(signed_in, column_id, "A", "B")) == 2


@pytest.mark.parametrize("body", [{"title": ""}, {"title": "X", "wip_limit": 0}, {"title": "X", "wip_limit": 100}])
def test_column_update_is_validated(signed_in, board_id, body):
    column_id = column_ids(signed_in, board_id)[0]
    assert signed_in.patch(f"/api/columns/{column_id}", json=body).status_code == 422


def test_create_and_update_card(signed_in, board_id):
    column_id = column_ids(signed_in, board_id)[0]
    first, second = add_cards(signed_in, column_id, "First", "Second")
    assert signed_in.get(f"/api/boards/{board_id}").json()["cards"][first] == {
        "id": first, "title": "First", "details": "", "priority": "none", "dueDate": None
    }

    board = signed_in.patch(
        f"/api/cards/{second}",
        json={"title": "Renamed", "details": "Notes", "priority": "high", "due_date": "2027-01-31"},
    ).json()
    assert card_ids_in(board, column_id) == [first, second]
    assert board["cards"][second] == {
        "id": second, "title": "Renamed", "details": "Notes", "priority": "high", "dueDate": "2027-01-31"
    }

    board = signed_in.patch(f"/api/cards/{second}", json={"title": "Renamed"}).json()
    assert board["cards"][second]["priority"] == "none"
    assert board["cards"][second]["dueDate"] is None


def test_create_card_with_priority_and_due_date(signed_in, board_id):
    column_id = column_ids(signed_in, board_id)[0]
    board = signed_in.post(
        "/api/cards", json={"column_id": column_id, "title": "Ship", "priority": "medium", "due_date": "2027-02-01"}
    ).json()
    card = board["cards"][card_ids_in(board, column_id)[0]]
    assert (card["priority"], card["dueDate"]) == ("medium", "2027-02-01")


@pytest.mark.parametrize("change", [{"priority": "urgent"}, {"due_date": "31/01/2027"}, {"due_date": "2027-02-30"}])
def test_card_fields_are_validated(signed_in, board_id, change):
    column_id = column_ids(signed_in, board_id)[0]
    (card,) = add_cards(signed_in, column_id, "Card")
    assert signed_in.post("/api/cards", json={"column_id": column_id, "title": "X", **change}).status_code == 422
    assert signed_in.patch(f"/api/cards/{card}", json={"title": "X", **change}).status_code == 422


def test_move_card_within_column(signed_in, board_id):
    column_id = column_ids(signed_in, board_id)[0]
    a, b, c = add_cards(signed_in, column_id, "A", "B", "C")

    board = signed_in.post(f"/api/cards/{a}/move", json={"column_id": column_id, "position": 2}).json()
    assert card_ids_in(board, column_id) == [b, c, a]

    board = signed_in.post(f"/api/cards/{c}/move", json={"column_id": column_id, "position": 0}).json()
    assert card_ids_in(board, column_id) == [c, b, a]
    assert stored_positions(column_id) == [0, 1, 2]


def test_move_card_across_columns(signed_in, board_id):
    source, target = column_ids(signed_in, board_id)[:2]
    a, b = add_cards(signed_in, source, "A", "B")
    (c,) = add_cards(signed_in, target, "C")

    board = signed_in.post(f"/api/cards/{a}/move", json={"column_id": target, "position": 0}).json()
    assert card_ids_in(board, source) == [b]
    assert card_ids_in(board, target) == [a, c]

    board = signed_in.post(f"/api/cards/{b}/move", json={"column_id": target, "position": 99}).json()
    assert card_ids_in(board, source) == []
    assert card_ids_in(board, target) == [a, c, b]
    assert stored_positions(target) == [0, 1, 2]


def test_delete_card_closes_gap(signed_in, board_id):
    column_id = column_ids(signed_in, board_id)[0]
    a, b, c = add_cards(signed_in, column_id, "A", "B", "C")

    board = signed_in.delete(f"/api/cards/{b}").json()
    assert card_ids_in(board, column_id) == [a, c]
    assert b not in board["cards"]
    assert stored_positions(column_id) == [0, 1]

    (d,) = add_cards(signed_in, column_id, "D")
    assert stored_positions(column_id) == [0, 1, 2]
    assert card_ids_in(signed_in.get(f"/api/boards/{board_id}").json(), column_id) == [a, c, d]


@pytest.mark.parametrize(
    ("method", "path", "body"),
    [
        ("GET", "/api/boards", None),
        ("POST", "/api/boards", {"title": "X"}),
        ("GET", "/api/boards/board-1", None),
        ("PATCH", "/api/boards/board-1", {"title": "X"}),
        ("DELETE", "/api/boards/board-1", None),
        ("PATCH", "/api/columns/col-1", {"title": "X"}),
        ("POST", "/api/cards", {"column_id": "col-1", "title": "X"}),
        ("PATCH", "/api/cards/card-1", {"title": "X"}),
        ("POST", "/api/cards/card-1/move", {"column_id": "col-1", "position": 0}),
        ("DELETE", "/api/cards/card-1", None),
        ("POST", "/api/boards/board-1/chat", {"message": "Hi"}),
        ("POST", "/api/boards/plan", {"goal": "Hi"}),
        ("GET", "/api/focus", None),
    ],
)
def test_board_routes_require_sign_in(client, method, path, body):
    assert client.request(method, path, json=body).status_code == 401


@pytest.mark.parametrize(
    ("method", "path", "body"),
    [
        ("GET", "/api/boards/{other_board}", None),
        ("PATCH", "/api/boards/{other_board}", {"title": "X"}),
        ("DELETE", "/api/boards/{other_board}", None),
        ("GET", "/api/boards/board-abc", None),
        ("PATCH", "/api/columns/{other_column}", {"title": "X"}),
        ("POST", "/api/cards", {"column_id": "{other_column}", "title": "X"}),
        ("PATCH", "/api/cards/{other_card}", {"title": "X"}),
        ("POST", "/api/cards/{other_card}/move", {"column_id": "{own_column}", "position": 0}),
        ("POST", "/api/cards/{own_card}/move", {"column_id": "{other_column}", "position": 0}),
        ("DELETE", "/api/cards/{other_card}", None),
        ("DELETE", "/api/cards/card-abc", None),
    ],
)
def test_other_users_data_returns_404(signed_in, board_id, other_user, method, path, body):
    own_column = column_ids(signed_in, board_id)[0]
    (own_card,) = add_cards(signed_in, own_column, "Mine")
    ids = {
        "other_board": other_user[0],
        "other_column": other_user[1],
        "other_card": other_user[2],
        "own_column": own_column,
        "own_card": own_card,
    }
    body = {key: str(value).format(**ids) for key, value in body.items()} if body else None

    response = signed_in.request(method, path.format(**ids), json=body)
    assert response.status_code == 404

    with db.connect() as conn:
        other_board = db.get_board(conn, db.parse_id(other_user[0], "board"))
    assert other_board["columns"][0]["title"] == "Backlog"
    assert other_board["cards"][other_user[2]]["title"] == "Private"


def test_users_only_see_their_own_boards(signed_in, other_user):
    assert other_user[0] not in [board["id"] for board in signed_in.get("/api/boards").json()]


def test_unit_of_work_holds_write_lock_from_first_read(signed_in):
    with db.connect() as conn:
        db.list_boards(conn, 1)
        other = sqlite3.connect(db.DB_PATH, timeout=0)
        with pytest.raises(sqlite3.OperationalError, match="locked"):
            other.execute("INSERT INTO sessions (token, user_id, expires_at) VALUES ('t', 1, 'x')")
        other.close()


def add_card(client, column_id: str, title: str, **fields) -> str:
    board = client.post("/api/cards", json={"column_id": column_id, "title": title, **fields}).json()
    return card_ids_in(board, column_id)[-1]


def test_focus_lists_urgent_open_cards_across_boards(signed_in, board_id, other_user):
    first = column_ids(signed_in, board_id)
    second_board = signed_in.post("/api/boards", json={"title": "Side"}).json()[1]["id"]
    second = column_ids(signed_in, second_board)

    later = add_card(signed_in, first[0], "Later", due_date="2027-05-01")
    add_card(signed_in, first[0], "No date, low", priority="low")
    urgent = add_card(signed_in, first[2], "No date, high", priority="high")
    soon_low = add_card(signed_in, second[1], "Soon, low", priority="low", due_date="2027-01-10")
    soon_high = add_card(signed_in, second[0], "Soon, high", priority="high", due_date="2027-01-10")
    add_card(signed_in, first[4], "Finished", priority="high", due_date="2027-01-01")

    focus = signed_in.get("/api/focus").json()
    assert [card["id"] for card in focus] == [soon_high, soon_low, later, urgent]
    assert focus[0] == {
        "id": soon_high,
        "title": "Soon, high",
        "details": "",
        "priority": "high",
        "dueDate": "2027-01-10",
        "boardId": second_board,
        "boardTitle": "Side",
        "columnTitle": "Backlog",
        "doneColumnId": second[4],
    }
    assert focus[3]["columnTitle"] == "In Progress"


def test_completed_card_leaves_focus(signed_in, board_id):
    columns = column_ids(signed_in, board_id)
    card = add_card(signed_in, columns[0], "Pay rent", due_date="2027-01-05")
    (item,) = signed_in.get("/api/focus").json()

    signed_in.post(f"/api/cards/{card}/move", json={"column_id": item["doneColumnId"], "position": 99})
    assert signed_in.get("/api/focus").json() == []
