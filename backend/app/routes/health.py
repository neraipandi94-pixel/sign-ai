from fastapi import APIRouter

from app.services.predictor_pytorch import get_model_status as pytorch_model_status

router = APIRouter(tags=["system"])


@router.get("/health")
def get_health() -> dict:
    model = pytorch_model_status()

    return {
        "status": "ok",
        "model_ready": model["ready"],
        "trained_classes": model["classes"],
        "model_type": "PyTorch CNN",
        "device": model.get("device"),
        "pytorch_model": {
            "ready": model["ready"],
            "classes": model["classes"],
            "device": model.get("device"),
            "error": model.get("error"),
        },
    }
