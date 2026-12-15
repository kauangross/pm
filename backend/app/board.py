from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app import db
from app.auth import current_user

router = APIRouter(prefix="/api")

User = Annotated[db.User, Depends(current_user)]


class BoardTitle(BaseModel):
    title: str = Field(min_length=1, max_length=80)


class ColumnUpdate(BaseModel):
    title: str = Field(min_length=1)
    wip_limit: int | None = Field(default=None, ge=1, le=99)


class CardUpdate(BaseModel):
    title: str = Field(min_length=1)
    details: str = ""
    priority: db.Priority = "none"
    due_date: date | None = None

    def fields(self) -> db.CardFields:
        return db.CardFields(self.title, self.details, self.priority, self.due_date)


class CardCreate(CardUpdate):
    column_id: str


class CardMove(BaseModel):
    column_id: str
    position: int = Field(ge=0)


@router.get("/boards")
def list_boards(user: User):
    with db.connect() as conn:
        return db.list_boards(conn, user.id)


@router.post("/boards", status_code=201)
def create_board(body: BoardTitle, user: User):
    with db.connect() as conn:
        db.create_board(conn, user.id, body.title)
        return db.list_boards(conn, user.id)


@router.get("/boards/{board_id}")
def read_board(board_id: str, user: User):
    with db.connect() as conn:
        return db.get_board(conn, db.check_board(conn, user.id, db.parse_id(board_id, "board")))


@router.patch("/boards/{board_id}")
def rename_board(board_id: str, body: BoardTitle, user: User):
    with db.connect() as conn:
        db.rename_board(conn, user.id, db.parse_id(board_id, "board"), body.title)
        return db.list_boards(conn, user.id)


@router.delete("/boards/{board_id}")
def delete_board(board_id: str, user: User):
    with db.connect() as conn:
        db.delete_board(conn, user.id, db.parse_id(board_id, "board"))
        return db.list_boards(conn, user.id)


@router.get("/focus")
def focus(user: User):
    with db.connect() as conn:
        return db.focus_cards(conn, user.id)


@router.patch("/columns/{column_id}")
def update_column(column_id: str, body: ColumnUpdate, user: User):
    with db.connect() as conn:
        column = db.parse_id(column_id, "col")
        board_id = db.column_board(conn, user.id, column)
        db.update_column(conn, board_id, column, body.title, body.wip_limit)
        return db.get_board(conn, board_id)


@router.post("/cards")
def create_card(body: CardCreate, user: User):
    with db.connect() as conn:
        column = db.parse_id(body.column_id, "col")
        board_id = db.column_board(conn, user.id, column)
        db.create_card(conn, board_id, column, body.fields())
        return db.get_board(conn, board_id)


@router.patch("/cards/{card_id}")
def update_card(card_id: str, body: CardUpdate, user: User):
    with db.connect() as conn:
        card = db.parse_id(card_id, "card")
        board_id = db.card_board(conn, user.id, card)
        db.update_card(conn, board_id, card, body.fields())
        return db.get_board(conn, board_id)


@router.post("/cards/{card_id}/move")
def move_card(card_id: str, body: CardMove, user: User):
    with db.connect() as conn:
        card = db.parse_id(card_id, "card")
        board_id = db.card_board(conn, user.id, card)
        db.move_card(conn, board_id, card, db.parse_id(body.column_id, "col"), body.position)
        return db.get_board(conn, board_id)


@router.delete("/cards/{card_id}")
def delete_card(card_id: str, user: User):
    with db.connect() as conn:
        card = db.parse_id(card_id, "card")
        board_id = db.card_board(conn, user.id, card)
        db.delete_card(conn, board_id, card)
        return db.get_board(conn, board_id)
