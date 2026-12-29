
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile

from app.services.auth import get_current_user
from app.services.predictor_pytorch import (
    get_model_status as pt_status,
    predict_image as pt_predict,
)

router = APIRouter(tags=["recognition"])

MAX_IMAGE_BYTES = 5 * 1024 * 1024
ALLOWED_TYPES = {"image/jpeg", "image/png", "image/webp"}


@router.post("/predict")
async def predict(
    file: UploadFile = File(...),
    confidence_threshold: float = Form(default=0.60, ge=0.40, le=0.99),
    _user=Depends(get_current_user),
) -> dict:

    if file.content_type not in ALLOWED_TYPES:
        raise HTTPException(
            status_code=415,
            detail="Upload a JPEG, PNG, or WebP image."
        )

    content = await file.read(MAX_IMAGE_BYTES + 1)

    if len(content) > MAX_IMAGE_BYTES:
        raise HTTPException(
            status_code=413,
            detail="Image must be 5 MB or smaller."
        )

    if not content:
        raise HTTPException(status_code=400, detail="Empty image.")

    try:
        status = pt_status()

        if not status["ready"]:
            raise HTTPException(
                status_code=503,
                detail=f"PyTorch model unavailable: {status.get('error')}"
            )

        return pt_predict(content, confidence_threshold)

    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
