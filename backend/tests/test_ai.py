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


@live
def test_plan_board_from_a_goal(signed_in, board_id):
    response = signed_in.post("/api/boards/plan", json={"goal": "Run a 10k race in 8 weeks"})
    assert response.status_code == 201
    new_board = response.json()[-1]
    board = signed_in.get(f"/api/boards/{new_board['id']}").json()
    backlog = board["columns"][0]["cardIds"]
    assert 5 <= len(backlog) <= 12
    due_dates = [board["cards"][card_id]["dueDate"] for card_id in backlog]
    assert all(due_dates)
    assert max(due_dates) <= (date.today() + timedelta(weeks=9)).isoformat()
