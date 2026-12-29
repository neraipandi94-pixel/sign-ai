"""
Phase 6 — /api/train and /api/dataset endpoints.

POST /api/train    — trigger sklearn model training (synchronous, streams log)
GET  /api/dataset  — return per-letter sample counts and training readiness
GET  /api/train/status — latest model metadata / training status
"""
from __future__ import annotations

import sqlite3
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse

from app.services.auth import get_current_user
from app.services.train_sklearn import get_dataset_stats, train
from app.services.predictor_sklearn import get_model_status, reload_model

router = APIRouter(tags=["training"])


@router.get("/dataset")
def dataset_stats(_user: sqlite3.Row = Depends(get_current_user)) -> dict:
    """Return per-letter sample counts and whether the dataset is ready to train."""
    return get_dataset_stats()


@router.get("/train/status")
def training_status(_user: sqlite3.Row = Depends(get_current_user)) -> dict:
    """Return current model metadata (accuracy, classes, results, etc.)."""
    return get_model_status()


@router.post("/train")
def start_training(_user: sqlite3.Row = Depends(get_current_user)):
    """
    Train all three models (RF, SVM, MLP), select the best, save it, and
    stream progress lines back to the client as plain text.
    """
    stats = get_dataset_stats()
    if not stats.get("ready"):
        raise HTTPException(
            status_code=422,
            detail=stats.get("reason", "Dataset is not ready for training."),
        )

    def _stream():
        log: list[str] = []

        def on_progress(msg: str):
            log.append(msg)
            yield f"data: {msg}\n\n"

        # We can't use a true generator inside a callback easily, so collect
        # messages and flush after training.
        messages: list[str] = []

        def collect(msg: str):
            messages.append(msg)

        try:
            result = train(progress_callback=collect)
            for m in messages:
                yield f"data: {m}\n\n"
            yield f"data: DONE accuracy={result['test_accuracy']:.4f} f1={result['test_f1_macro']:.4f}\n\n"
            reload_model()
        except ValueError as exc:
            for m in messages:
                yield f"data: {m}\n\n"
            yield f"data: ERROR {exc}\n\n"
        except Exception as exc:
            for m in messages:
                yield f"data: {m}\n\n"
            yield f"data: ERROR Unexpected error during training: {exc}\n\n"

    return StreamingResponse(_stream(), media_type="text/event-stream")
