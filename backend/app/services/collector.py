import csv
import os
import re
from pathlib import Path

from app.services.landmarks import extract_landmarks


DATA_DIR = Path(os.getenv("SIGNBRIDGE_DATA_DIR", Path(__file__).resolve().parents[2] / "data"))
SAMPLES_PATH = DATA_DIR / "landmark_samples.csv"


def append_sample(image_bytes: bytes, label: str, session_id: str) -> None:
    landmarks = extract_landmarks(image_bytes)
    if landmarks is None:
        raise ValueError("No hand detected. Position the labeled sign clearly in the frame.")
    if not re.fullmatch(r"[A-Za-z0-9_-]{8,80}", session_id):
        raise ValueError("Session ID must contain 8-80 letters, numbers, underscores, or hyphens.")

    DATA_DIR.mkdir(parents=True, exist_ok=True)
    with SAMPLES_PATH.open("a", newline="", encoding="utf-8") as sample_file:
        writer = csv.writer(sample_file)
        if sample_file.tell() == 0:
            writer.writerow(["session_id", "label", *[f"f{i}" for i in range(63)]])
        writer.writerow([session_id, label, *[f"{value:.8f}" for value in landmarks]])
