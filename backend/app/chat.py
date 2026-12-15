import sqlite3
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException
from openai import OpenAIError
from pydantic import BaseModel, Field, ValidationError

from app import ai, db
from app.auth import current_user

router = APIRouter(prefix="/api")


class Message(BaseModel):
    role: Literal["user", "assistant"]
    content: str


class ChatRequest(BaseModel):
    message: str = Field(min_length=1)
    history: list[Message] = []


def apply(conn: sqlite3.Connection, board_id: int, operation) -> None:
    match operation:
        case ai.CreateCard():
            column_id = db.parse_id(operation.column_id, "col")
            db.create_card(conn, board_id, column_id, operation.title, operation.details)
        case ai.UpdateCard():
            card_id = db.parse_id(operation.card_id, "card")
            db.update_card(conn, board_id, card_id, operation.title, operation.details)
        case ai.MoveCard():
            card_id = db.parse_id(operation.card_id, "card")
            column_id = db.parse_id(operation.column_id, "col")
            db.move_card(conn, board_id, card_id, column_id, max(operation.position, 0))
        case ai.DeleteCard():
            db.delete_card(conn, board_id, db.parse_id(operation.card_id, "card"))


@router.post("/chat")
def chat(body: ChatRequest, username: Annotated[str, Depends(current_user)]):
    with db.connect() as conn:
        board_id = db.get_board_id(conn, username)
        board = db.get_board(conn, board_id)

    # The model call runs outside any database transaction
    history = [message.model_dump() for message in body.history]
    try:
        result = ai.plan_changes(board, history, body.message)
    except (OpenAIError, ValidationError) as error:
        raise HTTPException(status_code=502, detail="The AI request failed") from error

    # One transaction: an operation with a bad id raises 404 and nothing is applied
    with db.connect() as conn:
        for operation in result.operations:
            apply(conn, board_id, operation)
        return {"reply": result.reply, "board": db.get_board(conn, board_id)}
