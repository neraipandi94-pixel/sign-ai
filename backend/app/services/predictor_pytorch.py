
import json
import os
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn
from PIL import Image
from io import BytesIO
from torchvision import transforms

MODEL_DIR = Path(os.getenv("SIGN_AI_MODEL_DIR", r"D:\SignAI\models"))
MODEL_PATH = MODEL_DIR / "best_sign_model.pth"

DEVICE = torch.device("cuda" if torch.cuda.is_available() else "cpu")

class SignCNN(nn.Module):
    def __init__(self, num_classes):
        super().__init__()

        self.features = nn.Sequential(
            nn.Conv2d(3, 16, 3, padding=1),
            nn.ReLU(inplace=True),
            nn.MaxPool2d(2),

            nn.Conv2d(16, 32, 3, padding=1),
            nn.ReLU(inplace=True),
            nn.MaxPool2d(2),

            nn.Conv2d(32, 64, 3, padding=1),
            nn.ReLU(inplace=True),
            nn.MaxPool2d(2)
        )

        self.classifier = nn.Sequential(
            nn.Flatten(),
            nn.Linear(64 * 6 * 6, 128),
            nn.ReLU(inplace=True),
            nn.Dropout(0.3),
            nn.Linear(128, num_classes)
        )

    def forward(self, x):
        return self.classifier(self.features(x))


_model = None
_class_names = []

transform = transforms.Compose([
    transforms.Resize((48, 48)),
    transforms.ToTensor()
])


def _load_model():
    global _model, _class_names

    if _model is None:
        if not MODEL_PATH.is_file():
            raise RuntimeError(f"Model not found: {MODEL_PATH}")

        checkpoint = torch.load(
            MODEL_PATH,
            map_location=DEVICE,
            weights_only=True
        )

        _class_names = checkpoint["class_names"]

        _model = SignCNN(len(_class_names)).to(DEVICE)
        _model.load_state_dict(checkpoint["model_state_dict"])
        _model.eval()

    return _model


def get_model_status():
    try:
        _load_model()
        return {
            "ready": True,
            "classes": _class_names,
            "device": str(DEVICE)
        }
    except Exception as error:
        return {
            "ready": False,
            "classes": [],
            "error": str(error)
        }


def predict_image(image_bytes, confidence_threshold=0.60):
    model = _load_model()

    try:
        image = Image.open(BytesIO(image_bytes)).convert("RGB")
    except Exception as error:
        raise ValueError("Unable to read uploaded image.") from error

    tensor = transform(image).unsqueeze(0).to(DEVICE)

    with torch.inference_mode():
        logits = model(tensor)
        probabilities = torch.softmax(logits, dim=1)[0]

    index = int(torch.argmax(probabilities).item())
    confidence = float(probabilities[index].item())

    accepted = confidence >= confidence_threshold

    return {
        "hand_detected": True,
        "prediction": _class_names[index] if accepted else None,
        "confidence": confidence,
        "trained_classes": _class_names,
        "message": None if accepted else
            "Uncertain gesture. Hold a clear sign and try again."
    }
