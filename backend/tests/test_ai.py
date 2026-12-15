import os
from datetime import date, timedelta

import pytest

live = pytest.mark.skipif(not os.environ.get("OPENROUTER_API_KEY"), reason="OPENROUTER_API_KEY not set")


@live
def test_chat_creates_card(signed_in, board_id):
    response = signed_in.post(
        f"/api/boards/{board_id}/chat", json={"message": "Add a card titled 'Write release notes' to the Backlog column."}
    )
    assert response.status_code == 200
    board = response.json()["board"]
    backlog = board["columns"][0]["cardIds"]
    assert [board["cards"][card_id]["title"] for card_id in backlog] == ["Write release notes"]


@live
def test_chat_sets_priority_and_due_date(signed_in, board_id):
    response = signed_in.post(
        f"/api/boards/{board_id}/chat",
        json={"message": "Add a high priority card titled 'Pay taxes' to the Backlog column, due tomorrow."},
    )
    assert response.status_code == 200
    board = response.json()["board"]
    (card_id,) = board["columns"][0]["cardIds"]
    card = board["cards"][card_id]
    assert (card["title"], card["priority"]) == ("Pay taxes", "high")
    assert card["dueDate"] == (date.today() + timedelta(days=1)).isoformat()
