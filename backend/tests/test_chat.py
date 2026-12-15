import json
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


def setup_board(client) -> tuple[list[str], list[str]]:
    columns = [column["id"] for column in client.get("/api/board").json()["columns"]]
    for title in ["A", "B", "C"]:
        board = client.post("/api/cards", json={"column_id": columns[0], "title": title}).json()
    return columns, board["columns"][0]["cardIds"]


def test_applies_all_operation_types(signed_in, model):
    columns, (a, b, c) = setup_board(signed_in)
    model.result = operations(
        {"type": "create_card", "column_id": columns[1], "title": "New", "details": "Made by AI"},
        {"type": "update_card", "card_id": a, "title": "A2", "details": "Edited"},
        {"type": "move_card", "card_id": b, "column_id": columns[1], "position": 0},
        {"type": "delete_card", "card_id": c},
    )

    response = signed_in.post("/api/chat", json={"message": "Change things"})
    assert response.status_code == 200
    body = response.json()
    assert body["reply"] == "Done"

    board = body["board"]
    assert board["columns"][0]["cardIds"] == [a]
    assert board["cards"][a] == {"id": a, "title": "A2", "details": "Edited"}
    first, new = board["columns"][1]["cardIds"]
    assert first == b
    assert board["cards"][new]["title"] == "New"
    assert c not in board["cards"]
    assert signed_in.get("/api/board").json() == board


def test_sends_board_and_history_to_model(signed_in, model):
    setup_board(signed_in)
    before = signed_in.get("/api/board").json()
    history = [
        {"role": "user", "content": "Hi"},
        {"role": "assistant", "content": "Hello"},
    ]

    response = signed_in.post("/api/chat", json={"message": "What is on my board?", "history": history})
    assert response.json() == {"reply": "Done", "board": before}

    (request,) = model.requests
    system, *rest = request["messages"]
    assert system["role"] == "system"
    assert json.dumps(before) in system["content"]
    assert rest == [*history, {"role": "user", "content": "What is on my board?"}]
    assert request["model"] == "openai/gpt-oss-120b"
    assert request["response_format"] is ai.ChatResult


@pytest.mark.parametrize("bad_card", ["other_card", "card-999", "not-an-id"])
def test_bad_id_applies_nothing(signed_in, model, other_user, bad_card):
    columns, (a, _, _) = setup_board(signed_in)
    before = signed_in.get("/api/board").json()
    card_id = other_user[1] if bad_card == "other_card" else bad_card
    model.result = operations(
        {"type": "create_card", "column_id": columns[0], "title": "New", "details": ""},
        {"type": "update_card", "card_id": a, "title": "A2", "details": ""},
        {"type": "delete_card", "card_id": card_id},
    )

    assert signed_in.post("/api/chat", json={"message": "Go"}).status_code == 404
    assert signed_in.get("/api/board").json() == before


def invalid_reply_error(reply: str):
    try:
        ai.ChatResult.model_validate_json(reply)
    except ValueError as error:
        return error


EMPTY_TITLE = {"type": "create_card", "column_id": "col-1", "title": "", "details": ""}


@pytest.mark.parametrize(
    "error",
    [
        OpenAIError("down"),
        invalid_reply_error('{"reply": "Hi"}'),
        invalid_reply_error(json.dumps({"reply": "Hi", "operations": [EMPTY_TITLE]})),
    ],
)
def test_model_failure_returns_502(signed_in, model, error):
    model.error = error
    response = signed_in.post("/api/chat", json={"message": "Hi"})
    assert response.status_code == 502


def test_model_without_result_returns_502(signed_in, model):
    model.result = None
    response = signed_in.post("/api/chat", json={"message": "Hi"})
    assert response.status_code == 502


@pytest.mark.parametrize(
    ("message", "history_length", "status"),
    [("x" * 4000, 20, 200), ("x" * 4001, 0, 422), ("Hi", 21, 422)],
)
def test_limits_message_and_history(signed_in, model, message, history_length, status):
    history = [{"role": "user", "content": "Earlier"}] * history_length
    response = signed_in.post("/api/chat", json={"message": message, "history": history})
    assert response.status_code == status
