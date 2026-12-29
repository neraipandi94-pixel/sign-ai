import sqlite3

from fastapi import APIRouter, Depends, HTTPException, Query

from app.database.database import database_connection
from app.models.schemas import TranslationCreate, TranslationRecord
from app.services.auth import get_current_user

router = APIRouter(tags=["history"])


@router.get("/history", response_model=list[TranslationRecord])
def list_history(
    limit: int = Query(default=50, ge=1, le=200),
    user: sqlite3.Row = Depends(get_current_user),
) -> list[TranslationRecord]:
    with database_connection() as connection:
        rows = connection.execute(
            "SELECT id, text, created_at FROM translations WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT ?",
            (user["id"], limit),
        ).fetchall()
    return [TranslationRecord(**dict(row)) for row in rows]


@router.post("/history", response_model=TranslationRecord, status_code=201)
def create_history(
    item: TranslationCreate,
    user: sqlite3.Row = Depends(get_current_user),
) -> TranslationRecord:
    text = item.text.strip()
    if not text:
        raise HTTPException(status_code=422, detail="Translation text cannot be blank.")
    with database_connection() as connection:
        cursor = connection.execute(
            "INSERT INTO translations(text, user_id) VALUES (?, ?)", (text, user["id"])
        )
        row = connection.execute(
            "SELECT id, text, created_at FROM translations WHERE id = ?", (cursor.lastrowid,)
        ).fetchone()
    return TranslationRecord(**dict(row))


@router.delete("/history/{translation_id}", status_code=204)
def delete_history(translation_id: int, user: sqlite3.Row = Depends(get_current_user)) -> None:
    with database_connection() as connection:
        cursor = connection.execute(
            "DELETE FROM translations WHERE id = ? AND user_id = ?",
            (translation_id, user["id"]),
        )
        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail="Translation not found.")
