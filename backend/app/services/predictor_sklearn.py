"""
Phase 5 — sklearn-based live predictor.

Loads the joblib model saved by train_sklearn.py and predicts ASL letters
from 63-dimensional normalised landmark vectors.

Landmark extraction is handled upstream (collector.py / landmarks.py).
This module is intentionally free of OpenCV / MediaPipe / TensorFlow so it
runs with only scikit-learn installed.
"""
from __future__ import annotations

import json
import os
import threading
from pathlib import Path
from typing import Any

import joblib
import numpy as np

MODEL_DIR = Path(os.getenv("SIGNBRIDGE_SKLEARN_MODEL_DIR", Path(__file__).resolve().parents[2] / "trained_models"))
MODEL_PATH    = MODEL_DIR / "asl_sklearn.joblib"
ENCODER_PATH  = MODEL_DIR / "label_encoder.joblib"
METADATA_PATH = MODEL_DIR / "sklearn_metadata.json"

DEFAULT_THRESHOLD = float(os.getenv("SIGNBRIDGE_CONFIDENCE_THRESHOLD", "0.60"))

_lock    = threading.Lock()
_model   = None
_encoder = None
_meta: dict[str, Any] | None = None


def _read_metadata() -> dict[str, Any]:
    if not METADATA_PATH.is_file():
        return {}
    try:
        return json.loads(METADATA_PATH.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {}


def get_model_status() -> dict[str, Any]:
    meta = _read_metadata()
    ready = MODEL_PATH.is_file() and ENCODER_PATH.is_file() and bool(meta.get("classes"))
    return {
        "ready": ready,
        "classes": meta.get("classes", []),
        "test_accuracy": meta.get("test_accuracy"),
        "test_f1_macro": meta.get("test_f1_macro"),
        "confusion_matrix": meta.get("confusion_matrix"),
        "best_model": meta.get("best_model"),
        "sample_count": meta.get("sample_count"),
        "all_model_results": meta.get("all_model_results"),
    }


def _load_model() -> tuple[Any, Any, dict[str, Any]]:
    global _model, _encoder, _meta
    with _lock:
        if _model is None or _encoder is None:
            if not MODEL_PATH.is_file() or not ENCODER_PATH.is_file():
                raise RuntimeError(
                    "No trained model found. Collect ASL samples then click Train Model."
                )
            try:
                _model   = joblib.load(MODEL_PATH)
                _encoder = joblib.load(ENCODER_PATH)
                _meta    = _read_metadata()
            except Exception as exc:
                _model = _encoder = None
                raise RuntimeError(f"Could not load saved model: {exc}") from exc
    return _model, _encoder, _meta or {}


def reload_model() -> None:
    """Force reload on next prediction (call after retraining)."""
    global _model, _encoder, _meta
    with _lock:
        _model = _encoder = _meta = None


def predict_landmarks(
    landmarks: np.ndarray,
    confidence_threshold: float | None = None,
) -> dict[str, Any]:
    """
    Predict from a (63,) float32 landmark vector.
    Returns the same schema as the TF predictor so the route layer is unchanged.
    """
    model, encoder, meta = _load_model()
    threshold = confidence_threshold if confidence_threshold is not None else float(
        meta.get("confidence_threshold", DEFAULT_THRESHOLD)
    )
    classes = meta.get("classes", list(encoder.classes_))

    vec = landmarks.reshape(1, 63)
    if hasattr(model, "predict_proba"):
        proba = model.predict_proba(vec)[0]
        idx   = int(np.argmax(proba))
        conf  = float(proba[idx])
    else:
        # fallback for models without predict_proba
        idx  = int(model.predict(vec)[0])
        conf = 1.0

    accepted  = conf >= threshold
    predicted = classes[idx] if accepted and idx < len(classes) else None

    return {
        "hand_detected": True,
        "prediction":    predicted,
        "confidence":    round(conf, 4),
        "trained_classes": classes,
        "message": None if accepted else "Confidence too low — hold the sign steadier and try again.",
    }
