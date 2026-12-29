import asyncio
import ipaddress
import logging
import os

from fastapi import APIRouter, File, HTTPException, Request, UploadFile

from app.services.speech import transcribe_audio


router = APIRouter(tags=["speech"])
logger = logging.getLogger(__name__)
ALLOWED_FRONTEND_ORIGINS = {
    origin.strip()
    for origin in os.getenv(
        "SIGNBRIDGE_CORS_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173",
    ).split(",")
    if origin.strip()
}
MAX_AUDIO_BYTES = 20 * 1024 * 1024
ALLOWED_AUDIO_TYPES = {
    "audio/mp4",
    "audio/mpeg",
    "audio/ogg",
    "audio/wav",
    "audio/webm",
    "audio/x-wav",
}


@router.post("/speech/transcribe")
async def transcribe(
    request: Request,
    file: UploadFile = File(...),
) -> dict[str, object]:
    if request.headers.get("origin") not in ALLOWED_FRONTEND_ORIGINS:
        raise HTTPException(status_code=403, detail="Offline dictation is limited to the local app.")
    client = request.client
    try:
        is_local_request = client is not None and ipaddress.ip_address(client.host).is_loopback
    except ValueError:
        is_local_request = False
    if not is_local_request:
        raise HTTPException(status_code=403, detail="Offline dictation is available only on this computer.")

    content_type = (file.content_type or "").split(";", maxsplit=1)[0].strip().lower()
    if content_type not in ALLOWED_AUDIO_TYPES:
        raise HTTPException(
            status_code=415,
            detail="Record audio as WebM, Ogg, MP4, WAV, or MPEG and try again.",
        )
    audio = await file.read(MAX_AUDIO_BYTES + 1)
    if len(audio) > MAX_AUDIO_BYTES:
        raise HTTPException(status_code=413, detail="Audio recording must be 20 MB or smaller.")
    if not audio:
        raise HTTPException(status_code=400, detail="The audio recording is empty.")

    try:
        return await asyncio.to_thread(transcribe_audio, audio)
    except ImportError as error:
        raise HTTPException(
            status_code=503,
            detail="Offline dictation is not installed. Install the backend requirements, then retry.",
        ) from error
    except (OSError, RuntimeError, ValueError) as error:
        logger.exception("Offline speech transcription failed")
        raise HTTPException(
            status_code=503,
            detail="Offline transcription could not complete. Check that the model finished downloading, then retry.",
        ) from error
