import json
import os
from datetime import date
from functools import cache
from typing import Literal

from openai import OpenAI, OpenAIError
from pydantic import BaseModel, Field

from app import db

MODEL = "openai/gpt-oss-120b"
EXTRA_BODY = {"provider": {"require_parameters": True}}

SYSTEM_PROMPT = """You help the user manage their Kanban board. You can create, edit, move and delete cards. You cannot add, remove or rename columns.

Put your answer to the user in `reply`, as short plain text. Put the board changes in `operations`; they are applied in order:
- create_card: adds a card at the end of a column
- update_card: replaces a card's title, details, priority and due date (send all of them, keeping the parts that should not change)
- move_card: moves a card to a 0-based position in a column (0 is the top)
- delete_card: deletes a card

A card's priority is none, low, medium or high; use none unless the user asks for a priority or it is clearly urgent. Its due_date is a date (YYYY-MM-DD) or null. Today is {today}.

Use only ids from the board below. A card you create has no id yet, so it cannot be edited or moved in the same response. Leave `operations` empty when nothing should change, for example when answering a question.

Current board (JSON):
"""


class CreateCard(BaseModel):
    type: Literal["create_card"]
    column_id: str
    title: str = Field(min_length=1)
    details: str
    priority: db.Priority
    due_date: date | None


class UpdateCard(BaseModel):
    type: Literal["update_card"]
    card_id: str
    title: str = Field(min_length=1)
    details: str
    priority: db.Priority
    due_date: date | None


class MoveCard(BaseModel):
    type: Literal["move_card"]
    card_id: str
    column_id: str
    position: int


class DeleteCard(BaseModel):
    type: Literal["delete_card"]
    card_id: str


Operation = CreateCard | UpdateCard | MoveCard | DeleteCard


class ChatResult(BaseModel):
    reply: str
    operations: list[Operation]


@cache
def client() -> OpenAI:
    return OpenAI(base_url="https://openrouter.ai/api/v1", api_key=os.environ.get("OPENROUTER_API_KEY"))


PLAN_PROMPT = """You turn a goal into a Kanban board of concrete tasks. Today is {today}.

Return a short board `title` (at most 6 words) and 5 to 12 `cards` in the order they should be done. Each card has a short `title`, `details` with one sentence on what done looks like, a `priority` (none, low, medium or high; high only for the few tasks that block the rest), and a `due_date` (YYYY-MM-DD). If the goal has a deadline, spread the due dates up to it; otherwise use null. Write in the language of the goal."""


class PlannedCard(BaseModel):
    title: str = Field(min_length=1)
    details: str
    priority: db.Priority
    due_date: date | None


class BoardPlan(BaseModel):
    title: str = Field(min_length=1, max_length=80)
    cards: list[PlannedCard]


def today() -> str:
    return date.today().strftime("%A, %Y-%m-%d")


def _parse[T: BaseModel](messages: list[dict], response_format: type[T]) -> T:
    completion = client().chat.completions.parse(
        model=MODEL,
        messages=messages,
        response_format=response_format,
        reasoning_effort="low",
        extra_body=EXTRA_BODY,
    )
    result = completion.choices[0].message.parsed
    if result is None:
        raise OpenAIError("The model returned no result")
    return result


def plan_changes(board: dict, history: list[dict], message: str) -> ChatResult:
    messages = [
        {"role": "system", "content": SYSTEM_PROMPT.format(today=today()) + json.dumps(board)},
        *history,
        {"role": "user", "content": message},
    ]
    return _parse(messages, ChatResult)


def plan_board(goal: str) -> BoardPlan:
    messages = [
        {"role": "system", "content": PLAN_PROMPT.format(today=today())},
        {"role": "user", "content": goal},
    ]
    return _parse(messages, BoardPlan)
