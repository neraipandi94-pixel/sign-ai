# API

The local API is served at `http://localhost:8000`; interactive OpenAPI documentation is available at `/docs`.

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/auth/register` | Create a local username/password account and start a session |
| POST | `/api/auth/login` | Sign in and set an HttpOnly session cookie |
| GET | `/api/auth/me` | Return the signed-in account |
| POST | `/api/auth/logout` | Revoke the current session and clear its cookie |
| POST | `/api/speech/transcribe` | Transcribe multipart audio locally; auto-detect a Whisper-supported language |
| GET | `/api/health` | API status, whether a trained model is installed, and its classes |
| POST | `/api/predict` | Multipart `file` JPEG/PNG/WebP frame and optional `confidence_threshold` (0.50–0.99); returns hand state, prediction, confidence, trained classes |
| POST | `/api/samples` | Explicitly collect a multipart frame with one-letter `label` and `session_id`; persists landmarks only |
| GET | `/api/history?limit=50` | List saved translations, newest first; limit 1–200 |
| POST | `/api/history` | Save JSON `{"text":"..."}` (1–2000 characters) |
| DELETE | `/api/history/{id}` | Delete one saved translation; returns 404 if missing |
| GET | `/api/statistics` | Saved letter/word counts, recent translations, and model test accuracy if available |

All routes except health, registration, login, and speech transcription require the local session cookie. Speech transcription is limited to the configured frontend origin and loopback requests so login-screen dictation works without exposing the audio endpoint to other computers. Audio is not retained. The multilingual `tiny` speech model downloads on first use; after that initial download, transcription runs offline on the local CPU. Install it separately with `backend/requirements-speech.txt` when using the base backend dependencies. The model path can be set with `SIGNBRIDGE_SPEECH_MODEL_DIR`.

Accounts are local to this SQLite database. Passwords are stored as salted PBKDF2 hashes; sessions use HttpOnly, SameSite=Strict cookies and expire after 30 days. There is no password recovery. Translation history and statistics are scoped to the signed-in account. Existing translations from before accounts were added remain unassigned and are not shown to any account.

`/api/predict` returns HTTP 503 when a hand is detected but no usable trained model is installed. Low-confidence predictions return `prediction: null`; no-hand responses return `hand_detected: false`. Uploads are limited to 5 MB and image dimensions to 4096 × 4096.

For deployment, set `SIGNBRIDGE_CORS_ORIGINS` to a comma-separated allowlist of exact frontend origins. Do not use wildcard origins with credentials.
