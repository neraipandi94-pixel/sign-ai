import csv
import json
import os
from pathlib import Path

import numpy as np
from sklearn.metrics import accuracy_score, confusion_matrix, classification_report
from sklearn.model_selection import GroupShuffleSplit
import tensorflow as tf

from app.services.predictor import METADATA_PATH, MODEL_PATH


DATA_DIR = Path(os.getenv("SIGNBRIDGE_DATA_DIR", Path(__file__).resolve().parents[2] / "data"))
SAMPLES_PATH = DATA_DIR / "landmark_samples.csv"


def load_samples() -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    if not SAMPLES_PATH.is_file():
        raise SystemExit(f"No sample file at {SAMPLES_PATH}. Collect labeled webcam samples first.")

    groups: list[str] = []
    labels: list[str] = []
    features: list[list[float]] = []
    with SAMPLES_PATH.open(newline="", encoding="utf-8") as sample_file:
        reader = csv.DictReader(sample_file)
        required = {"session_id", "label", *(f"f{i}" for i in range(63))}
        if not required.issubset(reader.fieldnames or []):
            raise SystemExit("Sample file is missing required session, label, or landmark columns.")
        for row in reader:
            try:
                values = [float(row[f"f{i}"]) for i in range(63)]
            except (TypeError, ValueError) as error:
                raise SystemExit("Sample file contains invalid landmark values.") from error
            if row["label"] not in "ABCDEFGHIJKLMNOPQRSTUVWXYZ" or len(row["label"]) != 1:
                raise SystemExit(f"Invalid alphabet label in sample file: {row['label']!r}")
            if row["label"] in {"J", "Z"}:
                raise SystemExit("J and Z are motion-based and cannot be trained by this still-image pipeline.")
            groups.append(row["session_id"])
            labels.append(row["label"])
            features.append(values)

    if not features:
        raise SystemExit("No labeled samples are available.")
    return np.asarray(features, np.float32), np.asarray(labels), np.asarray(groups)


def main() -> None:
    x, y, groups = load_samples()
    classes = sorted(set(y))
    for label in classes:
        sessions = set(groups[y == label])
        if len(sessions) < 3:
            raise SystemExit(
                f"Class {label} needs samples from at least 3 distinct collection sessions; "
                f"found {len(sessions)}."
            )

    first_split = GroupShuffleSplit(n_splits=1, test_size=0.2, random_state=42)
    train_val_idx, test_idx = next(first_split.split(x, y, groups))
    second_split = GroupShuffleSplit(n_splits=1, test_size=0.25, random_state=43)
    train_rel, val_rel = next(
        second_split.split(x[train_val_idx], y[train_val_idx], groups[train_val_idx])
    )
    train_idx, val_idx = train_val_idx[train_rel], train_val_idx[val_rel]
    label_to_index = {label: index for index, label in enumerate(classes)}
    y_indices = np.asarray([label_to_index[label] for label in y])

    for name, indices in (("train", train_idx), ("validation", val_idx), ("test", test_idx)):
        if set(y[indices]) != set(classes):
            missing = sorted(set(classes) - set(y[indices]))
            raise SystemExit(
                f"The {name} split is missing classes {missing}. Collect each class across "
                "more independent sessions; splits are kept session-disjoint to prevent leakage."
            )

    model = tf.keras.Sequential(
        [
            tf.keras.layers.Input(shape=(63,)),
            tf.keras.layers.Dense(128, activation="relu"),
            tf.keras.layers.Dropout(0.25),
            tf.keras.layers.Dense(64, activation="relu"),
            tf.keras.layers.Dense(len(classes), activation="softmax"),
        ]
    )
    model.compile(
        optimizer="adam",
        loss="sparse_categorical_crossentropy",
        metrics=["accuracy"],
    )
    model.fit(
        x[train_idx],
        y_indices[train_idx],
        validation_data=(x[val_idx], y_indices[val_idx]),
        epochs=100,
        batch_size=32,
        callbacks=[tf.keras.callbacks.EarlyStopping(patience=12, restore_best_weights=True)],
        verbose=2,
    )

    predictions = model.predict(x[test_idx], verbose=0).argmax(axis=1)
    test_accuracy = float(accuracy_score(y_indices[test_idx], predictions))
    matrix = confusion_matrix(y_indices[test_idx], predictions, labels=range(len(classes)))
    report = classification_report(
        y_indices[test_idx], predictions, labels=range(len(classes)),
        target_names=classes, output_dict=True, zero_division=0
    )
    MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)
    model.save(MODEL_PATH)
    METADATA_PATH.write_text(
        json.dumps(
            {
                "classes": classes,
                "test_accuracy": test_accuracy,
                "confusion_matrix": matrix.tolist(),
                "classification_report": report,
                "confidence_threshold": 0.75,
                "split_groups": {
                    "train": sorted(set(groups[train_idx])),
                    "validation": sorted(set(groups[val_idx])),
                    "test": sorted(set(groups[test_idx])),
                },
                "sample_count": len(y),
            },
            indent=2,
        ),
        encoding="utf-8",
    )
    print(f"Saved {MODEL_PATH}; held-out test accuracy: {test_accuracy:.3f}")


if __name__ == "__main__":
    main()
