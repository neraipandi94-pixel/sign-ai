"""
Phase 2 & 3 — sklearn-based training pipeline.

Trains Random Forest, SVM, and MLP on collected ASL landmark samples,
selects the best model by held-out test F1 (macro), saves it with joblib,
and writes a metadata JSON file compatible with predictor_sklearn.py.

No TensorFlow dependency.  Requires only scikit-learn (already installed).
"""
from __future__ import annotations

import csv
import json
import os
import time
from collections import Counter
from pathlib import Path
from typing import Any

import joblib
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
)
from sklearn.model_selection import GroupShuffleSplit
from sklearn.neural_network import MLPClassifier
from sklearn.preprocessing import LabelEncoder
from sklearn.svm import SVC

DATA_DIR = Path(os.getenv("SIGNBRIDGE_DATA_DIR", Path(__file__).resolve().parents[2] / "data"))
SAMPLES_PATH = DATA_DIR / "landmark_samples.csv"

MODEL_DIR = Path(os.getenv("SIGNBRIDGE_SKLEARN_MODEL_DIR", Path(__file__).resolve().parents[2] / "trained_models"))
MODEL_PATH = MODEL_DIR / "asl_sklearn.joblib"
ENCODER_PATH = MODEL_DIR / "label_encoder.joblib"
METADATA_PATH = MODEL_DIR / "sklearn_metadata.json"

# Minimum sessions per class before training is allowed.
MIN_SESSIONS_PER_CLASS = 1   # relaxed so users can train after a single session


# ──────────────────────────────────────────────────────────────────────────────
# Phase 2 — Data loading & preprocessing
# ──────────────────────────────────────────────────────────────────────────────

def load_dataset() -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Return (X features, y labels, groups session_ids) or raise ValueError."""
    if not SAMPLES_PATH.is_file():
        raise ValueError("No training data found. Collect labeled webcam samples first.")

    groups: list[str] = []
    labels: list[str] = []
    features: list[list[float]] = []

    with SAMPLES_PATH.open(newline="", encoding="utf-8") as fh:
        reader = csv.DictReader(fh)
        required = {"session_id", "label", *(f"f{i}" for i in range(63))}
        missing_cols = required - set(reader.fieldnames or [])
        if missing_cols:
            raise ValueError(f"Sample CSV is missing columns: {missing_cols}")

        seen: set[tuple] = set()   # de-duplicate identical rows
        for row in reader:
            lbl = row["label"].upper().strip()
            if lbl not in set("ABCDEFGHIJKLMNOPQRSTUVWXYZ") or lbl in {"J", "Z"}:
                continue   # skip invalid / motion letters silently
            try:
                vals = tuple(float(row[f"f{i}"]) for i in range(63))
            except (TypeError, ValueError):
                continue   # skip malformed rows
            key = (lbl,) + vals
            if key in seen:
                continue   # skip exact duplicates
            seen.add(key)
            features.append(list(vals))
            labels.append(lbl)
            groups.append(row["session_id"])

    if not features:
        raise ValueError("Sample file exists but contains no valid rows.")

    return (
        np.asarray(features, dtype=np.float32),
        np.asarray(labels),
        np.asarray(groups),
    )


def get_dataset_stats() -> dict[str, Any]:
    """Return per-letter counts, session counts, and readiness info without training."""
    if not SAMPLES_PATH.is_file():
        return {"total": 0, "per_label": {}, "sessions": 0, "ready": False, "reason": "No data collected yet."}

    labels: list[str] = []
    session_set: set[str] = set()
    per_label_sessions: dict[str, set] = {}

    with SAMPLES_PATH.open(newline="", encoding="utf-8") as fh:
        reader = csv.DictReader(fh)
        if not {"session_id", "label"}.issubset(set(reader.fieldnames or [])):
            return {"total": 0, "per_label": {}, "sessions": 0, "ready": False, "reason": "CSV format error."}
        for row in reader:
            lbl = row["label"].upper().strip()
            if lbl not in set("ABCDEFGHIJKLMNOPQRSTUVWXYZ") or lbl in {"J", "Z"}:
                continue
            labels.append(lbl)
            session_set.add(row["session_id"])
            per_label_sessions.setdefault(lbl, set()).add(row["session_id"])

    counts = dict(Counter(labels))
    classes = sorted(counts.keys())

    # Readiness: need at least 5 samples per class (can train with 1 session)
    not_enough = [lbl for lbl in classes if counts.get(lbl, 0) < 5]
    if not classes:
        reason = "No valid samples collected yet."
        ready = False
    elif not_enough:
        reason = f"Need at least 5 samples for: {', '.join(not_enough)}"
        ready = False
    elif len(classes) < 2:
        reason = "Need samples for at least 2 different letters."
        ready = False
    else:
        reason = f"{len(classes)} classes ready to train."
        ready = True

    return {
        "total": len(labels),
        "per_label": counts,
        "per_label_sessions": {k: len(v) for k, v in per_label_sessions.items()},
        "sessions": len(session_set),
        "classes": classes,
        "ready": ready,
        "reason": reason,
    }


# ──────────────────────────────────────────────────────────────────────────────
# Phase 3 — Model training & comparison
# ──────────────────────────────────────────────────────────────────────────────

def _build_candidates() -> list[tuple[str, Any]]:
    return [
        ("Random Forest", RandomForestClassifier(
            n_estimators=200,
            max_depth=None,
            min_samples_leaf=2,
            n_jobs=-1,
            random_state=42,
        )),
        ("SVM", SVC(
            kernel="rbf",
            C=10.0,
            gamma="scale",
            probability=True,
            random_state=42,
        )),
        ("MLP", MLPClassifier(
            hidden_layer_sizes=(256, 128),
            activation="relu",
            solver="adam",
            max_iter=500,
            early_stopping=True,
            validation_fraction=0.1,
            random_state=42,
        )),
    ]


def train(progress_callback=None) -> dict[str, Any]:
    """
    Full training run.  Returns a results dict with per-model metrics and
    the name + path of the best saved model.

    progress_callback(message: str) is called with status updates if provided.
    """
    def emit(msg: str):
        if progress_callback:
            progress_callback(msg)

    emit("Loading dataset…")
    X, y, groups = load_dataset()
    emit(f"Loaded {len(y)} samples across {len(set(groups))} sessions.")

    classes = sorted(set(y))
    if len(classes) < 2:
        raise ValueError("Need samples for at least 2 ASL letters before training.")

    # ── split ──────────────────────────────────────────────────────────────
    # Use 80 / 20 train-test split.  If multiple sessions exist, split is
    # session-disjoint to prevent leakage.  With a single session we fall
    # back to a random split (still useful for a first smoke-test).
    unique_sessions = set(groups)
    if len(unique_sessions) >= 2:
        splitter = GroupShuffleSplit(n_splits=1, test_size=0.20, random_state=42)
        train_idx, test_idx = next(splitter.split(X, y, groups))
    else:
        # Single session fallback — simple random 80/20
        rng = np.random.default_rng(42)
        all_idx = np.arange(len(y))
        rng.shuffle(all_idx)
        split = int(0.80 * len(all_idx))
        train_idx, test_idx = all_idx[:split], all_idx[split:]

    emit(f"Split: {len(train_idx)} train / {len(test_idx)} test samples.")

    # Encode labels
    le = LabelEncoder()
    le.fit(classes)
    y_train_enc = le.transform(y[train_idx])
    y_test_enc  = le.transform(y[test_idx])

    # ── train all three models ─────────────────────────────────────────────
    results: dict[str, Any] = {}
    best_name: str | None = None
    best_model: Any = None
    best_f1: float = -1.0

    for name, clf in _build_candidates():
        emit(f"Training {name}…")
        t0 = time.perf_counter()
        clf.fit(X[train_idx], y_train_enc)
        elapsed = time.perf_counter() - t0

        preds = clf.predict(X[test_idx])
        acc   = float(accuracy_score(y_test_enc, preds))
        f1    = float(f1_score(y_test_enc, preds, average="macro", zero_division=0))
        cm    = confusion_matrix(y_test_enc, preds, labels=range(len(classes))).tolist()
        report = classification_report(
            y_test_enc, preds,
            labels=range(len(classes)),
            target_names=classes,
            output_dict=True,
            zero_division=0,
        )

        results[name] = {
            "accuracy": round(acc, 4),
            "f1_macro": round(f1, 4),
            "precision_macro": round(report["macro avg"]["precision"], 4),
            "recall_macro":    round(report["macro avg"]["recall"], 4),
            "confusion_matrix": cm,
            "classification_report": report,
            "training_time_s": round(elapsed, 2),
        }
        emit(f"{name}: acc={acc:.3f}  f1={f1:.3f}  ({elapsed:.1f}s)")

        if f1 > best_f1:
            best_f1   = f1
            best_name = name
            best_model = clf

    # ── Phase 4 — save best model ──────────────────────────────────────────
    emit(f"Best model: {best_name} (F1={best_f1:.3f}). Saving…")
    MODEL_DIR.mkdir(parents=True, exist_ok=True)
    joblib.dump(best_model, MODEL_PATH)
    joblib.dump(le, ENCODER_PATH)

    metadata = {
        "version": "1.0",
        "best_model": best_name,
        "classes": classes,
        "test_accuracy": results[best_name]["accuracy"],
        "test_f1_macro": results[best_name]["f1_macro"],
        "confusion_matrix": results[best_name]["confusion_matrix"],
        "classification_report": results[best_name]["classification_report"],
        "confidence_threshold": 0.60,
        "sample_count": len(y),
        "train_count": len(train_idx),
        "test_count": len(test_idx),
        "all_model_results": results,
    }
    METADATA_PATH.write_text(json.dumps(metadata, indent=2), encoding="utf-8")
    emit("Done. Model saved.")

    return metadata


# ──────────────────────────────────────────────────────────────────────────────
# CLI entry point
# ──────────────────────────────────────────────────────────────────────────────

if __name__ == "__main__":
    result = train(progress_callback=print)
    print(f"\nBest model : {result['best_model']}")
    print(f"Accuracy   : {result['test_accuracy']:.3f}")
    print(f"F1 macro   : {result['test_f1_macro']:.3f}")
