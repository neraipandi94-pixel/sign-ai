import os

from fastapi import APIRouter, Depends, Request, Response
from pydantic import BaseModel, Field

from app.services.auth import (
    SESSION_COOKIE,
    SESSION_DAYS,
    authenticate_user,
    create_session,
    delete_session,
    get_current_user,
    register_user,
)


router = APIRouter(prefix="/auth", tags=["authentication"])


class Credentials(BaseModel):
    username: str = Field(min_length=3, max_length=32)
    password: str = Field(min_length=1, max_length=1024)


def _session_response(response: Response, user: dict[str, object]) -> dict[str, object]:
    token, _ = create_session(int(user["id"]))
    response.set_cookie(
        SESSION_COOKIE,
        token,
        max_age=SESSION_DAYS * 24 * 60 * 60,
        httponly=True,
        secure=os.getenv("SIGNBRIDGE_COOKIE_SECURE", "false").lower() == "true",
        samesite="strict",
        path="/api",
    )
    return {"id": user["id"], "username": user["username"]}


@router.post("/register", status_code=201)
def create_account(credentials: Credentials, response: Response) -> dict[str, object]:
    user = register_user(credentials.username, credentials.password)
    return _session_response(response, user)


@router.post("/login")
def login(credentials: Credentials, response: Response) -> dict[str, object]:
    user = authenticate_user(credentials.username, credentials.password)
    return _session_response(response, user)


@router.get("/me")
def current_account(user=Depends(get_current_user)) -> dict[str, object]:
    return {"id": user["id"], "username": user["username"]}


@router.post("/logout", status_code=204)
def logout(request: Request, response: Response) -> None:
    delete_session(request)
    response.delete_cookie(SESSION_COOKIE, path="/api", httponly=True, samesite="strict")
