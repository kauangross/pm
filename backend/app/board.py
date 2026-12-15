from typing import Annotated

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app import db
from app.auth import current_user

router = APIRouter(prefix="/api")

User = Annotated[str, Depends(current_user)]


class ColumnUpdate(BaseModel):
    title: str = Field(min_length=1)


class CardCreate(BaseModel):
    column_id: str
    title: str = Field(min_length=1)
    details: str = ""


class CardUpdate(BaseModel):
    title: str = Field(min_length=1)
    details: str = ""


class CardMove(BaseModel):
    column_id: str
    position: int = Field(ge=0)


@router.get("/board")
def read_board(username: User):
    with db.connect() as conn:
        return db.get_board(conn, db.get_board_id(conn, username))


@router.patch("/columns/{column_id}")
def rename_column(column_id: str, body: ColumnUpdate, username: User):
    with db.connect() as conn:
        board_id = db.get_board_id(conn, username)
        db.rename_column(conn, board_id, db.parse_id(column_id, "col"), body.title)
        return db.get_board(conn, board_id)


@router.post("/cards")
def create_card(body: CardCreate, username: User):
    with db.connect() as conn:
        board_id = db.get_board_id(conn, username)
        db.create_card(conn, board_id, db.parse_id(body.column_id, "col"), body.title, body.details)
        return db.get_board(conn, board_id)


@router.patch("/cards/{card_id}")
def update_card(card_id: str, body: CardUpdate, username: User):
    with db.connect() as conn:
        board_id = db.get_board_id(conn, username)
        db.update_card(conn, board_id, db.parse_id(card_id, "card"), body.title, body.details)
        return db.get_board(conn, board_id)


@router.post("/cards/{card_id}/move")
def move_card(card_id: str, body: CardMove, username: User):
    with db.connect() as conn:
        board_id = db.get_board_id(conn, username)
        db.move_card(
            conn,
            board_id,
            db.parse_id(card_id, "card"),
            db.parse_id(body.column_id, "col"),
            body.position,
        )
        return db.get_board(conn, board_id)


@router.delete("/cards/{card_id}")
def delete_card(card_id: str, username: User):
    with db.connect() as conn:
        board_id = db.get_board_id(conn, username)
        db.delete_card(conn, board_id, db.parse_id(card_id, "card"))
        return db.get_board(conn, board_id)
