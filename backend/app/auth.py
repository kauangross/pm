from typing import Annotated

from fastapi import APIRouter, Cookie, Depends, HTTPException, Response
from pydantic import BaseModel, Field

from app import db
from app.security import verify_password

SESSION_COOKIE = "session"

router = APIRouter(prefix="/api")


class Credentials(BaseModel):
    username: str
    password: str


class NewAccount(BaseModel):
    username: str = Field(min_length=3, max_length=32, pattern=r"^[a-zA-Z0-9_.-]+$")
    password: str = Field(min_length=8, max_length=128)


def current_user(session: Annotated[str | None, Cookie()] = None) -> db.User:
    if session:
        with db.connect() as conn:
            user = db.session_user(conn, session)
        if user:
            return user
    raise HTTPException(status_code=401, detail="Not signed in")


def start_session(response: Response, user_id: int, conn) -> None:
    token = db.create_session(conn, user_id)
    response.set_cookie(
        SESSION_COOKIE, token, httponly=True, samesite="lax", max_age=db.SESSION_DAYS * 86400
    )


@router.post("/register", status_code=201)
def register(account: NewAccount, response: Response):
    with db.connect() as conn:
        user = db.create_user(conn, account.username, account.password)
        if user is None:
            raise HTTPException(status_code=409, detail="That username is taken")
        start_session(response, user.id, conn)
    return {"username": user.username}


@router.post("/login")
def login(credentials: Credentials, response: Response):
    with db.connect() as conn:
        row = db.find_user(conn, credentials.username)
        if row is None or not verify_password(credentials.password, row["password_hash"]):
            raise HTTPException(status_code=401, detail="Invalid username or password")
        start_session(response, row["id"], conn)
    return {"username": row["username"]}


@router.post("/logout")
def logout(response: Response, session: Annotated[str | None, Cookie()] = None):
    if session:
        with db.connect() as conn:
            db.delete_session(conn, session)
    response.delete_cookie(SESSION_COOKIE)
    return {"status": "ok"}


@router.get("/me")
def me(user: Annotated[db.User, Depends(current_user)]):
    return {"username": user.username}
