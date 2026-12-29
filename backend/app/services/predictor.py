import json
import os
from pathlib import Path
from typing import Any

from app.services.landmarks import extract_landmarks


MODEL_DIR = Path(os.getenv("SIGNBRIDGE_MODEL_DIR", Path(__file__).resolve().parents[2] / "trained_models"))
MODEL_PATH = MODEL_DIR / "asl_alphabet.keras"
METADATA_PATH = MODEL_DIR / "metadata.json"
DEFAULT_THRESHOLD = float(os.getenv("SIGNBRIDGE_CONFIDENCE_THRESHOLD", "0.75"))
_loaded_model: Any | None = None
_loaded_metadata: dict[str, Any] | None = None


def _read_metadata() -> dict[str, Any]:
    if not METADATA_PATH.is_file():
        return {}
    try:
        return json.loads(METADATA_PATH.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {}


def get_model_status() -> dict[str, Any]:
    metadata = _read_metadata()
    return {
        "ready": MODEL_PATH.is_file() and bool(metadata.get("classes")),
        "classes": metadata.get("classes", []),
        "test_accuracy": metadata.get("test_accuracy"),
        "confusion_matrix": metadata.get("confusion_matrix"),
    }


def _get_model() -> tuple[Any, dict[str, Any]]:
    global _loaded_model, _loaded_metadata
    status = get_model_status()
    if not status["ready"]:
        raise RuntimeError(
            "No trained ASL model is installed. Collect labeled samples from multiple sessions, "
            "then run the training script."
        )
    if _loaded_model is None or _loaded_metadata is None:
        try:
            import tensorflow as tf

            _loaded_model = tf.keras.models.load_model(MODEL_PATH)
            _loaded_metadata = _read_metadata()
        except (OSError, ValueError, ImportError) as error:
            raise RuntimeError(f"Unable to load the trained model: {error}") from error
    return _loaded_model, _loaded_metadata


def predict_image(image_bytes: bytes, confidence_threshold: float | None = None) -> dict[str, Any]:
    import numpy as np

    landmarks = extract_landmarks(image_bytes)
    status = get_model_status()
    if landmarks is None:
        return {
            "hand_detected": False,
            "prediction": None,
            "confidence": None,
            "trained_classes": status["classes"],
            "message": "No hand detected. Center one hand in the camera view.",
        }

    model, metadata = _get_model()
    probabilities = np.asarray(model.predict(landmarks.reshape(1, 63), verbose=0)[0])
    index = int(np.argmax(probabilities))
    confidence = float(probabilities[index])
    labels = metadata["classes"]
    threshold = confidence_threshold or float(metadata.get("confidence_threshold", DEFAULT_THRESHOLD))
    accepted = confidence >= threshold
    return {
        "hand_detected": True,
        "prediction": labels[index] if accepted else None,
        "confidence": confidence,
        "trained_classes": labels,
        "message": None if accepted else "Uncertain gesture. Hold a clear sign and try again.",
    }
