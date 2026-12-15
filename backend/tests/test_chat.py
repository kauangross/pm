import json
from datetime import date
from types import SimpleNamespace

import pytest
from openai import OpenAIError

from app import ai


class FakeClient:
    def __init__(self):
        self.result = ai.ChatResult(reply="Done", operations=[])
        self.error = None
        self.requests = []
        self.chat = SimpleNamespace(completions=self)

    def parse(self, **request):
        self.requests.append(request)
        if self.error:
            raise self.error
        message = SimpleNamespace(parsed=self.result)
        return SimpleNamespace(choices=[SimpleNamespace(message=message)])


@pytest.fixture
def model(monkeypatch):
    fake = FakeClient()
    monkeypatch.setattr(ai, "client", lambda: fake)
    return fake


def operations(*items: dict) -> ai.ChatResult:
    return ai.ChatResult.model_validate({"reply": "Done", "operations": list(items)})


def setup_board(client, board_id) -> tuple[list[str], list[str]]:
    columns = [column["id"] for column in client.get(f"/api/boards/{board_id}").json()["columns"]]
    for title in ["A", "B", "C"]:
        board = client.post("/api/cards", json={"column_id": columns[0], "title": title}).json()
    return columns, board["columns"][0]["cardIds"]


def test_applies_all_operation_types(signed_in, board_id, model):
    columns, (a, b, c) = setup_board(signed_in, board_id)
    model.result = operations(
        {"type": "create_card", "column_id": columns[1], "title": "New", "details": "Made by AI",
         "priority": "low", "due_date": "2027-03-01"},
        {"type": "update_card", "card_id": a, "title": "A2", "details": "Edited", "priority": "high", "due_date": None},
        {"type": "move_card", "card_id": b, "column_id": columns[1], "position": 0},
        {"type": "delete_card", "card_id": c},
    )

    response = signed_in.post(f"/api/boards/{board_id}/chat", json={"message": "Change things"})
    assert response.status_code == 200
    body = response.json()
    assert body["reply"] == "Done"

    board = body["board"]
    assert board["columns"][0]["cardIds"] == [a]
    assert board["cards"][a] == {"id": a, "title": "A2", "details": "Edited", "priority": "high", "dueDate": None}
    first, new = board["columns"][1]["cardIds"]
    assert first == b
    assert board["cards"][new] == {
        "id": new, "title": "New", "details": "Made by AI", "priority": "low", "dueDate": "2027-03-01"
    }
    assert c not in board["cards"]
    assert signed_in.get(f"/api/boards/{board_id}").json() == board


def test_sends_board_and_history_to_model(signed_in, board_id, model):
    setup_board(signed_in, board_id)
    before = signed_in.get(f"/api/boards/{board_id}").json()
    history = [
        {"role": "user", "content": "Hi"},
        {"role": "assistant", "content": "Hello"},
    ]

    response = signed_in.post(f"/api/boards/{board_id}/chat", json={"message": "What is on my board?", "history": history})
    assert response.json() == {"reply": "Done", "board": before}

    (request,) = model.requests
    system, *rest = request["messages"]
    assert system["role"] == "system"
    assert json.dumps(before) in system["content"]
    assert f"Today is {date.today():%A, %Y-%m-%d}." in system["content"]
    assert rest == [*history, {"role": "user", "content": "What is on my board?"}]
    assert request["model"] == "openai/gpt-oss-120b"
    assert request["response_format"] is ai.ChatResult


@pytest.mark.parametrize("operation", [ai.CreateCard, ai.UpdateCard, ai.MoveCard, ai.DeleteCard])
def test_operation_type_comes_first(operation):
    assert next(iter(operation.model_fields)) == "type"


def card_on_second_board(client) -> str:
    second = client.post("/api/boards", json={"title": "Second"}).json()[1]["id"]
    column = client.get(f"/api/boards/{second}").json()["columns"][0]["id"]
    board = client.post("/api/cards", json={"column_id": column, "title": "Elsewhere"}).json()
    return board["columns"][0]["cardIds"][0]


@pytest.mark.parametrize("bad_card", ["other_user", "own_other_board", "card-999", "not-an-id"])
def test_bad_id_applies_nothing(signed_in, board_id, model, other_user, bad_card):
    columns, (a, _, _) = setup_board(signed_in, board_id)
    card_id = {
        "other_user": other_user[2],
        "own_other_board": card_on_second_board(signed_in),
    }.get(bad_card, bad_card)
    before = signed_in.get(f"/api/boards/{board_id}").json()
    model.result = operations(
        {"type": "create_card", "column_id": columns[0], "title": "New", "details": "", "priority": "none", "due_date": None},
        {"type": "update_card", "card_id": a, "title": "A2", "details": "", "priority": "none", "due_date": None},
        {"type": "delete_card", "card_id": card_id},
    )

    assert signed_in.post(f"/api/boards/{board_id}/chat", json={"message": "Go"}).status_code == 404
    assert signed_in.get(f"/api/boards/{board_id}").json() == before


def invalid_reply_error(reply: str):
    try:
        ai.ChatResult.model_validate_json(reply)
    except ValueError as error:
        return error


EMPTY_TITLE = {"type": "create_card", "column_id": "col-1", "title": "", "details": "", "priority": "none", "due_date": None}


@pytest.mark.parametrize(
    "error",
    [
        OpenAIError("down"),
        invalid_reply_error('{"reply": "Hi"}'),
        invalid_reply_error(json.dumps({"reply": "Hi", "operations": [EMPTY_TITLE]})),
    ],
)
def test_model_failure_returns_502(signed_in, board_id, model, error):
    model.error = error
    response = signed_in.post(f"/api/boards/{board_id}/chat", json={"message": "Hi"})
    assert response.status_code == 502


def test_model_without_result_returns_502(signed_in, board_id, model):
    model.result = None
    response = signed_in.post(f"/api/boards/{board_id}/chat", json={"message": "Hi"})
    assert response.status_code == 502


@pytest.mark.parametrize(
    ("message", "history_length", "status"),
    [("x" * 4000, 20, 200), ("x" * 4001, 0, 422), ("Hi", 21, 422)],
)
def test_limits_message_and_history(signed_in, board_id, model, message, history_length, status):
    history = [{"role": "user", "content": "Earlier"}] * history_length
    response = signed_in.post(f"/api/boards/{board_id}/chat", json={"message": message, "history": history})
    assert response.status_code == status


PLAN = ai.BoardPlan(
    title="Launch podcast",
    cards=[
        ai.PlannedCard(title="Pick a name", details="Name chosen.", priority="high", due_date=date(2027, 1, 8)),
        ai.PlannedCard(title="Record pilot", details="", priority="none", due_date=None),
    ],
)


def test_plan_creates_a_board_from_a_goal(signed_in, board_id, model):
    model.result = PLAN
    response = signed_in.post("/api/boards/plan", json={"goal": "Launch a podcast by February"})
    assert response.status_code == 201
    boards = response.json()
    assert [board["title"] for board in boards] == ["My board", "Launch podcast"]

    board = signed_in.get(f"/api/boards/{boards[1]['id']}").json()
    assert [column["title"] for column in board["columns"]] == ["Backlog", "Discovery", "In Progress", "Review", "Done"]
    cards = [board["cards"][card_id] for card_id in board["columns"][0]["cardIds"]]
    assert [(c["title"], c["details"], c["priority"], c["dueDate"]) for c in cards] == [
        ("Pick a name", "Name chosen.", "high", "2027-01-08"),
        ("Record pilot", "", "none", None),
    ]

    (request,) = model.requests
    system, user = request["messages"]
    assert f"Today is {date.today():%A, %Y-%m-%d}." in system["content"]
    assert user == {"role": "user", "content": "Launch a podcast by February"}
    assert request["response_format"] is ai.BoardPlan


def test_failed_plan_creates_nothing(signed_in, board_id, model):
    model.error = OpenAIError("down")
    assert signed_in.post("/api/boards/plan", json={"goal": "Anything"}).status_code == 502
    assert len(signed_in.get("/api/boards").json()) == 1


@pytest.mark.parametrize("goal", ["", "x" * 1001])
def test_plan_goal_is_validated(signed_in, model, goal):
    assert signed_in.post("/api/boards/plan", json={"goal": goal}).status_code == 422
    assert model.requests == []
