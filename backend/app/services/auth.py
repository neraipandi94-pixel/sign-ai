import base64
import hashlib
import hmac
import re
import secrets
from datetime import datetime, timedelta, timezone
import sqlite3

from fastapi import HTTPException, Request

from app.database.database import database_connection


SESSION_COOKIE = "signbridge_session"
SESSION_DAYS = 30
PBKDF2_ITERATIONS = 310_000
USERNAME_PATTERN = re.compile(r"^[A-Za-z0-9_.-]{3,32}$")


def _password_hash(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, PBKDF2_ITERATIONS)
    return "$".join(
        (
            "pbkdf2_sha256",
            str(PBKDF2_ITERATIONS),
            base64.urlsafe_b64encode(salt).decode("ascii"),
            base64.urlsafe_b64encode(digest).decode("ascii"),
        )
    )


def _verify_password(password: str, stored_hash: str) -> bool:
    try:
        algorithm, iterations, salt_text, digest_text = stored_hash.split("$")
        if algorithm != "pbkdf2_sha256":
            return False
        expected = base64.urlsafe_b64decode(digest_text.encode("ascii"))
        salt = base64.urlsafe_b64decode(salt_text.encode("ascii"))
        actual = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, int(iterations))
        return hmac.compare_digest(actual, expected)
    except (ValueError, TypeError):
        return False


def register_user(username: str, password: str) -> sqlite3.Row:
    username = username.strip()
    if not USERNAME_PATTERN.fullmatch(username):
        raise HTTPException(
            status_code=422,
            detail="Username must be 3-32 characters: letters, numbers, dot, underscore, or hyphen.",
        )
    if len(password) < 12:
        raise HTTPException(status_code=422, detail="Password must be at least 12 characters.")
    if len(password.encode("utf-8")) > 1024:
        raise HTTPException(status_code=422, detail="Password is too long.")

    try:
        with database_connection() as connection:
            cursor = connection.execute(
                "INSERT INTO users(username, password_hash) VALUES (?, ?)",
                (username, _password_hash(password)),
            )
            user = connection.execute(
                "SELECT id, username FROM users WHERE id = ?", (cursor.lastrowid,)
            ).fetchone()
    except sqlite3.IntegrityError as error:
        raise HTTPException(status_code=409, detail="That username is already registered.") from error
    return user


def authenticate_user(username: str, password: str) -> sqlite3.Row:
    with database_connection() as connection:
        user = connection.execute(
            "SELECT id, username, password_hash FROM users WHERE username = ? COLLATE NOCASE",
            (username.strip(),),
        ).fetchone()
    if user is None or not _verify_password(password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Incorrect username or password.")
    return user


def create_session(user_id: int) -> tuple[str, str]:
    token = secrets.token_urlsafe(32)
    expires_at = datetime.now(timezone.utc) + timedelta(days=SESSION_DAYS)
    token_hash = hashlib.sha256(token.encode("ascii")).hexdigest()
    with database_connection() as connection:
        connection.execute("DELETE FROM auth_sessions WHERE expires_at <= ?", (datetime.now(timezone.utc).isoformat(),))
        connection.execute(
            "INSERT INTO auth_sessions(user_id, token_hash, expires_at) VALUES (?, ?, ?)",
            (user_id, token_hash, expires_at.isoformat()),
        )
    return token, expires_at.isoformat()


def get_current_user(request: Request) -> sqlite3.Row:
    token = request.cookies.get(SESSION_COOKIE)
    if not token:
        raise HTTPException(status_code=401, detail="Sign in to continue.")
    token_hash = hashlib.sha256(token.encode("ascii", errors="ignore")).hexdigest()
    with database_connection() as connection:
        row = connection.execute(
            """
            SELECT users.id, users.username
            FROM auth_sessions
            JOIN users ON users.id = auth_sessions.user_id
            WHERE auth_sessions.token_hash = ?
              AND auth_sessions.expires_at > ?
            """,
            (token_hash, datetime.now(timezone.utc).isoformat()),
        ).fetchone()
    if row is None:
        raise HTTPException(status_code=401, detail="Your session expired. Sign in again.")
    return row


def delete_session(request: Request) -> None:
    token = request.cookies.get(SESSION_COOKIE)
    if not token:
        return
    token_hash = hashlib.sha256(token.encode("ascii", errors="ignore")).hexdigest()
    with database_connection() as connection:
        connection.execute("DELETE FROM auth_sessions WHERE token_hash = ?", (token_hash,))
