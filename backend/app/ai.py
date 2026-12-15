import json
import os
from functools import cache
from typing import Literal

from openai import OpenAI
from pydantic import BaseModel, Field

MODEL = "openai/gpt-oss-120b"
# Route only to OpenRouter providers that support every parameter sent (structured output)
EXTRA_BODY = {"provider": {"require_parameters": True}}

SYSTEM_PROMPT = """You help the user manage their Kanban board. You can create, edit, move and delete cards. You cannot add, remove or rename columns.

Put your answer to the user in `reply`, as short plain text. Put the board changes in `operations`; they are applied in order:
- create_card: adds a card at the end of a column
- update_card: replaces a card's title and details (send both, keeping the parts that should not change)
- move_card: moves a card to a 0-based position in a column (0 is the top)
- delete_card: deletes a card

Use only ids from the board below. A card you create has no id yet, so it cannot be edited or moved in the same response. Leave `operations` empty when nothing should change, for example when answering a question.

Current board (JSON):
"""


class CreateCard(BaseModel):
    type: Literal["create_card"]
    column_id: str
    # Same rule as the board routes: a reply with an empty title fails to parse (502)
    title: str = Field(min_length=1)
    details: str


class UpdateCard(BaseModel):
    type: Literal["update_card"]
    card_id: str
    title: str = Field(min_length=1)
    details: str


class MoveCard(BaseModel):
    type: Literal["move_card"]
    card_id: str
    column_id: str
    position: int


class DeleteCard(BaseModel):
    type: Literal["delete_card"]
    card_id: str


class ChatResult(BaseModel):
    reply: str
    # A plain union becomes `anyOf` in the JSON schema, which structured output accepts
    operations: list[CreateCard | UpdateCard | MoveCard | DeleteCard]


@cache
def client() -> OpenAI:
    return OpenAI(base_url="https://openrouter.ai/api/v1", api_key=os.environ["OPENROUTER_API_KEY"])


def complete(messages: list[dict]) -> str:
    completion = client().chat.completions.create(
        model=MODEL, messages=messages, reasoning_effort="low", extra_body=EXTRA_BODY
    )
    return completion.choices[0].message.content


def plan_changes(board: dict, history: list[dict], message: str) -> ChatResult:
    """Ask the model for a reply and the operations to apply to the board."""
    messages = [
        {"role": "system", "content": SYSTEM_PROMPT + json.dumps(board)},
        *history,
        {"role": "user", "content": message},
    ]
    completion = client().chat.completions.parse(
        model=MODEL,
        messages=messages,
        response_format=ChatResult,
        reasoning_effort="low",
        extra_body=EXTRA_BODY,
    )
    return completion.choices[0].message.parsed
