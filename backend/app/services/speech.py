import io
import os
import threading
from pathlib import Path

import av
import numpy as np


MODEL_NAME = os.getenv("SIGNBRIDGE_SPEECH_MODEL", "tiny")
MODEL_DIR = Path(os.getenv("SIGNBRIDGE_SPEECH_MODEL_DIR", Path(__file__).resolve().parents[2] / "data" / "speech_models"))
SAMPLE_RATE = 16_000
MAX_AUDIO_SAMPLES = 60 * SAMPLE_RATE
_model = None
_model_lock = threading.Lock()


def _get_model():
    global _model
    if _model is None:
        with _model_lock:
            if _model is None:
                from faster_whisper import WhisperModel

                MODEL_DIR.mkdir(parents=True, exist_ok=True)
                repository = MODEL_NAME if "/" in MODEL_NAME else f"Systran/faster-whisper-{MODEL_NAME}"
                cached_model = MODEL_DIR / f"models--{repository.replace('/', '--')}"
                local_model_ready = any(
                    (snapshot / "model.bin").is_file()
                    for snapshot in (cached_model / "snapshots").glob("*")
                )
                _model = WhisperModel(
                    MODEL_NAME,
                    device="cpu",
                    compute_type="int8",
                    download_root=str(MODEL_DIR),
                    local_files_only=local_model_ready,
                )
    return _model


def _decode_audio(audio: bytes) -> np.ndarray:
    resampler = av.AudioResampler(format="s16", layout="mono", rate=SAMPLE_RATE)
    samples: list[np.ndarray] = []
    sample_count = 0
    try:
        with av.open(io.BytesIO(audio), mode="r") as container:
            for frame in container.decode(audio=0):
                for resampled in resampler.resample(frame):
                    array = resampled.to_ndarray().reshape(-1)
                    sample_count += array.size
                    if sample_count > MAX_AUDIO_SAMPLES:
                        raise ValueError("Recording must be 60 seconds or shorter.")
                    samples.append(array)
            for resampled in resampler.resample(None):
                array = resampled.to_ndarray().reshape(-1)
                sample_count += array.size
                if sample_count > MAX_AUDIO_SAMPLES:
                    raise ValueError("Recording must be 60 seconds or shorter.")
                samples.append(array)
    except av.error.FFmpegError as error:
        raise ValueError("The audio recording could not be decoded.") from error
    if not samples:
        raise ValueError("No audio could be decoded from the recording.")
    return np.concatenate(samples).astype(np.float32) / 32768.0


def transcribe_audio(audio: bytes) -> dict[str, object]:
    if not audio:
        raise ValueError("The audio recording is empty.")
    waveform = _decode_audio(audio)
    model = _get_model()
    segments, info = model.transcribe(
        waveform,
        beam_size=3,
        language=None,
        vad_filter=True,
    )
    text = " ".join(segment.text.strip() for segment in segments).strip()
    return {
        "text": text,
        "language": info.language,
        "language_probability": info.language_probability,
    }
