import sqlite3

from fastapi import APIRouter, Depends

from app.database.database import database_connection
from app.services.auth import get_current_user
from app.services.predictor import get_model_status as tf_model_status
from app.services.predictor_sklearn import get_model_status as sklearn_model_status

router = APIRouter(tags=["statistics"])


@router.get("/statistics")
def get_statistics(user: sqlite3.Row = Depends(get_current_user)) -> dict:
    with database_connection() as connection:
        rows = connection.execute(
            "SELECT text FROM translations WHERE user_id = ?", (user["id"],)
        ).fetchall()

    texts = [row["text"] for row in rows]

    # Prefer sklearn model status (always available on this setup)
    sk  = sklearn_model_status()
    tf  = tf_model_status()
    model = sk if sk["ready"] else tf

    return {
        "recognized_gestures":  sum(sum(c.isalpha() for c in t) for t in texts),
        "translated_words":     sum(len(t.split()) for t in texts),
        "translation_count":    len(texts),
        # sklearn fields
        "model_accuracy":       model.get("test_accuracy"),
        "model_f1_macro":       model.get("test_f1_macro"),
        "confusion_matrix":     model.get("confusion_matrix"),
        "model_ready":          model["ready"],
        "trained_classes":      model["classes"],
        "best_model_name":      model.get("best_model"),
        "sample_count":         model.get("sample_count"),
        "all_model_results":    model.get("all_model_results"),
    }
