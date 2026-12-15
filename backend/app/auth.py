import secrets
from typing import Annotated

from fastapi import APIRouter, Cookie, Depends, HTTPException, Response
from pydantic import BaseModel

from app import db

USERNAME = "user"
PASSWORD = "password"
SESSION_COOKIE = "session"

# token -> username; in memory, so a restart signs everyone out
sessions: dict[str, str] = {}

router = APIRouter(prefix="/api")


class Credentials(BaseModel):
    username: str
    password: str


def current_user(session: Annotated[str | None, Cookie()] = None) -> str:
    if session not in sessions:
        raise HTTPException(status_code=401, detail="Not signed in")
    return sessions[session]


@router.post("/login")
def login(credentials: Credentials, response: Response):
    if credentials.username != USERNAME or credentials.password != PASSWORD:
        raise HTTPException(status_code=401, detail="Invalid username or password")
    with db.connect() as conn:
        db.ensure_user(conn, credentials.username)
    token = secrets.token_urlsafe(32)
    sessions[token] = credentials.username
    response.set_cookie(SESSION_COOKIE, token, httponly=True, samesite="lax")
    return {"username": credentials.username}


@router.post("/logout")
def logout(response: Response, session: Annotated[str | None, Cookie()] = None):
    sessions.pop(session, None)
    response.delete_cookie(SESSION_COOKIE)
    return {"status": "ok"}


@router.get("/me")
def me(username: Annotated[str, Depends(current_user)]):
    return {"username": username}
