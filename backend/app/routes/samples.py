from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from pydantic import ValidationError

from app.services.auth import get_current_user
from app.services.collector import append_sample

router = APIRouter(tags=["data collection"])

MAX_IMAGE_BYTES = 5 * 1024 * 1024
ALLOWED_CONTENT_TYPES = {"image/jpeg", "image/png", "image/webp"}


@router.post("/samples", status_code=201)
async def collect_sample(
    label: str = Form(..., min_length=1, max_length=1),
    session_id: str = Form(..., min_length=8, max_length=80),
    file: UploadFile = File(...),
    _user=Depends(get_current_user),
) -> dict[str, str]:
    if label.upper() not in "ABCDEFGHIJKLMNOPQRSTUVWXYZ":
        raise HTTPException(status_code=422, detail="Label must be one ASL alphabet letter, A-Z.")
    if label.upper() in {"J", "Z"}:
        raise HTTPException(
            status_code=422,
            detail="J and Z require motion and are not supported by this still-image pipeline.",
        )
    if file.content_type not in ALLOWED_CONTENT_TYPES:
        raise HTTPException(status_code=415, detail="Upload a JPEG, PNG, or WebP camera frame.")
    content = await file.read(MAX_IMAGE_BYTES + 1)
    if len(content) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="Image must be 5 MB or smaller.")
    try:
        append_sample(content, label.upper(), session_id)
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    except RuntimeError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error
    return {"status": "saved", "label": label.upper()}
