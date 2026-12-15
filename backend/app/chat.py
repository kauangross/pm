import sqlite3
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException
from openai import OpenAIError
from pydantic import BaseModel, Field, ValidationError

from app import ai, db
from app.auth import current_user

router = APIRouter(prefix="/api")

MAX_MESSAGE_LENGTH = 4000
MAX_HISTORY = 20


class Message(BaseModel):
    role: Literal["user", "assistant"]
    content: str


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=MAX_MESSAGE_LENGTH)
    history: list[Message] = Field(default=[], max_length=MAX_HISTORY)


def card_fields(operation: ai.CreateCard | ai.UpdateCard) -> db.CardFields:
    return db.CardFields(operation.title, operation.details, operation.priority, operation.due_date)


def apply(conn: sqlite3.Connection, board_id: int, operation: ai.Operation) -> None:
    match operation:
        case ai.CreateCard():
            column_id = db.parse_id(operation.column_id, "col")
            db.create_card(conn, board_id, column_id, card_fields(operation))
        case ai.UpdateCard():
            card_id = db.parse_id(operation.card_id, "card")
            db.update_card(conn, board_id, card_id, card_fields(operation))
        case ai.MoveCard():
            card_id = db.parse_id(operation.card_id, "card")
            column_id = db.parse_id(operation.column_id, "col")
            db.move_card(conn, board_id, card_id, column_id, max(operation.position, 0))
        case ai.DeleteCard():
            db.delete_card(conn, board_id, db.parse_id(operation.card_id, "card"))


@router.post("/boards/{board_id}/chat")
def chat(board_id: str, body: ChatRequest, user: Annotated[db.User, Depends(current_user)]):
    with db.connect() as conn:
        number = db.check_board(conn, user.id, db.parse_id(board_id, "board"))
        board = db.get_board(conn, number)

    history = [message.model_dump() for message in body.history]
    try:
        result = ai.plan_changes(board, history, body.message)
    except (OpenAIError, ValidationError) as error:
        raise HTTPException(status_code=502, detail="The AI request failed") from error

    with db.connect() as conn:
        for operation in result.operations:
            apply(conn, number, operation)
        return {"reply": result.reply, "board": db.get_board(conn, number)}
