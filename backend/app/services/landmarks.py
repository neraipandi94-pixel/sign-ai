from typing import Any


def normalize_landmarks(points: Any) -> Any:
    import numpy as np

    if points.shape != (21, 3) or not np.isfinite(points).all():
        raise ValueError("Expected 21 valid hand landmarks.")
    centered = points - points[0]
    scale = float(np.max(np.abs(centered)))
    if scale <= 1e-8:
        raise ValueError("Hand landmarks do not contain a measurable hand shape.")
    return (centered / scale).astype(np.float32)


def extract_landmarks(image_bytes: bytes) -> Any | None:
    try:
        import cv2
        import mediapipe as mp
        import numpy as np
    except ImportError as error:
        raise RuntimeError(
            "Image recognition requires the backend AI dependencies. Use Python 3.11 or 3.12 "
            "and install backend/requirements.txt."
        ) from error

    encoded = np.frombuffer(image_bytes, dtype=np.uint8)
    image = cv2.imdecode(encoded, cv2.IMREAD_COLOR)
    if image is None:
        raise ValueError("The uploaded file is not a readable image.")
    height, width = image.shape[:2]
    if width > 4096 or height > 4096 or width < 32 or height < 32:
        raise ValueError("Image dimensions must be between 32 and 4096 pixels.")
    rgb = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
    with mp.solutions.hands.Hands(
        static_image_mode=True,
        max_num_hands=1,
        model_complexity=0,
        min_detection_confidence=0.5,
    ) as detector:
        results = detector.process(rgb)
    if not results.multi_hand_landmarks:
        return None
    hand = results.multi_hand_landmarks[0]
    points = np.array([[point.x, point.y, point.z] for point in hand.landmark], dtype=np.float32)
    return normalize_landmarks(points).reshape(63)
