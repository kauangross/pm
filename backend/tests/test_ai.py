import os

import pytest

live = pytest.mark.skipif(not os.environ.get("OPENROUTER_API_KEY"), reason="OPENROUTER_API_KEY not set")


@live
def test_chat_creates_card(signed_in):
    response = signed_in.post(
        "/api/chat", json={"message": "Add a card titled 'Write release notes' to the Backlog column."}
    )
    assert response.status_code == 200
    board = response.json()["board"]
    backlog = board["columns"][0]["cardIds"]
    assert [board["cards"][card_id]["title"] for card_id in backlog] == ["Write release notes"]
