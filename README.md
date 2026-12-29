# SignBridge AI

SignBridge AI is a camera-based learning workspace for **ASL alphabet fingerspelling**. It combines React, FastAPI, OpenCV, MediaPipe hand landmarks, TensorFlow, and SQLite to explore real-time recognition of individually trained static handshapes.

> **Scope and model status:** This project does not translate complete sign languages. It does not ship a trained model or claim an accuracy score. Recognition starts disabled until you collect labeled data and train a model. J and Z require motion and are intentionally excluded from the still-image classifier.

## Features

- Responsive welcome page, dashboard, live recognition, learning center, history, about, and settings views.
- Camera permission flow, device selection where supported, temporary frame capture, clear start/stop controls, and privacy-conscious sample collection.
- MediaPipe detection of 21 landmarks, wrist-relative normalization, model-backed predictions, confidence threshold, and hold-stable duplicate suppression.
- Text builder with manual letter entry, spaces, backspace, clear, browser speech synthesis, and saving/deleting/exporting SQLite-backed translations.
- Local username/password accounts with per-account translation history and logout.
- Multilingual offline dictation for the text builder, search, and account fields. Audio is recorded only until stopped and is transcribed locally; the speech model downloads on first use.
- Per-session grouped train/validation/test data split, held-out test accuracy, classification report, and confusion matrix.
- Explicit trained-class status. Unsupported classes and low-confidence inference do not produce guessed letters.

## Project layout

```text
frontend/
  src/
    components/Shared.jsx
    pages/LandingPage.jsx
    pages/pageMeta.js
    services/api.js
    App.jsx
    styles.css
backend/
  app/
    database/
    models/
    routes/
    services/
  tests/
  trained_models/
docs/
```

## Screenshots

No screenshots are bundled yet. Run the frontend locally and capture the welcome, dashboard, recognition, and learning views for a project showcase.

## Architecture

See [docs/architecture.md](docs/architecture.md) for the data flow and [docs/api.md](docs/api.md) for API details.

```mermaid
flowchart LR
  UI[React + browser camera] --> API[FastAPI]
  API --> CV[OpenCV + MediaPipe]
  CV --> LM[21 normalized landmarks]
  LM --> TF[TensorFlow model trained locally]
  TF --> UI
  UI -->|saved translations| DB[(SQLite)]
  UI -->|explicit sample capture| CSV[(Landmark CSV)]
  CSV --> TRAIN[Session-disjoint training + evaluation]
  TRAIN --> TF
```

## Requirements

- Node.js 20 or later.
- **Python 3.11 or 3.12** for the TensorFlow/MediaPipe AI pipeline. Python 3.14 is not currently supported by the pinned ML dependency wheels.
- A modern browser and webcam for live camera features.
- Internet access once to download the local speech model; dictation works offline after that download.

### 1. Start the backend

From the project root, in PowerShell:

```powershell
py -3.12 -m venv backend\.venv
backend\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -r backend\requirements.txt
Set-Location backend
python -m uvicorn app.main:app --reload
```

The API is at `http://localhost:8000`; interactive API documentation is at `http://localhost:8000/docs`. SQLite is created at `backend/data/signbridge.db`.

On first use of **Dictate**, the backend downloads the multilingual Whisper `tiny` model. Set `SIGNBRIDGE_SPEECH_MODEL_DIR` to a folder with enough free space if you want to keep the model outside the project. Later dictation runs locally without the browser speech service or an internet connection.

The app opens with local account registration/sign-in. Use a unique username and a password of at least 12 characters. Passwords are stored as salted hashes, and translation history is private to each account. There is no password reset. Optional password dictation is processed locally, but only speak a password when other people cannot hear you.

If you only want to explore history/statistics endpoints and your Python version cannot install the ML dependencies, run `python -m pip install -r backend\requirements-base.txt` from the project root. To add local dictation to a base install, use Python 3.11 or 3.12 and run `python -m pip install -r backend\requirements-speech.txt`. Prediction and sample collection require the AI dependencies.

### 2. Start the frontend

In a second PowerShell terminal:

```powershell
Set-Location frontend
npm install
npm run dev
```

Open the Vite URL (normally `http://localhost:5173`). To point at a different API origin, set `VITE_API_URL` before starting the dev server; the default is `http://localhost:8000/api`.

### Vercel frontend preview

The `frontend/` directory is configured for a static Vercel preview. Create or import the Git repository in Vercel and set the project root directory to `frontend`. Its Vercel config builds the preview mode and serves client-side routes.

This preview shows the public welcome page only. Login, camera recognition, dictation, and saved history require the FastAPI backend and are intentionally unavailable without a separately deployed API. The current SQLite database and local Whisper model are not deployed by this frontend configuration.

### 3. Collect data and train

Open **Live recognition**, allow camera access, select a letter, and explicitly capture a sample. Collect the desired labels across multiple independent recording sessions; see [docs/model-training.md](docs/model-training.md) for sample guidance, split rules, and outputs. Then, from `backend/`:

```powershell
python -m app.services.train_model
```

Training requires samples from at least three distinct sessions for every class and every class must appear in all three splits. The split is keyed by collection session to reduce sample leakage. If a split omits a class, collect more independent sessions and rerun. The model and metrics are generated under `backend/trained_models/` and are intentionally not committed by default.

## Dataset references

- [ASL fingerspelling reference — Lifeprint](https://www.lifeprint.com/asl101/fingerspelling/)
- [Wikimedia Commons — ASL alphabet media](https://commons.wikimedia.org/wiki/Category:American_Sign_Language_alphabet)

Verify dataset licensing and sign accuracy before using external images or samples. The project does not bundle these assets or automatically download third-party data. The learning view links to an external reference and labels classes according to the locally trained model.

## API endpoints

See [docs/api.md](docs/api.md). The core endpoints are health, predict, history list/create/delete, and statistics. The explicit `POST /api/samples` endpoint enables local landmark collection for model training.

## Testing

Backend unit tests (from `backend/`):

```powershell
python -m unittest discover -s tests
```

Frontend production build:

```powershell
Set-Location frontend
npm run build
```

The webcam needs a real browser permission grant to test on-device. Recognition and model accuracy cannot be verified until a suitable labeled dataset has been collected and trained.

## Security and privacy

- No API keys are required or stored in frontend code.
- The browser requests camera permission. Frames are sent to the local API for inference and are not saved.
- Only an explicit sample-capture action writes normalized landmarks and a user-selected label. No camera recording is retained.
- SQLite queries are parameterized; file size, MIME type, dimensions, text length, labels, and confidence threshold are validated.
- Set an exact `SIGNBRIDGE_CORS_ORIGINS` allowlist for a deployed frontend. Use HTTPS for non-local camera access.
- The system is an educational assistive prototype, not a substitute for a qualified interpreter.

## Future improvements

- Collect and evaluate broader, consented datasets and publish reproducible per-class benchmarks.
- Add temporal models for motion-based letters (J/Z) and dynamic signs.
- Add opt-in instructor-reviewed reference media with licensing and accessibility metadata.
- Add additional sign languages only with language-specific datasets and linguistic review; ISL is not currently supported.
- Add authentication and user-isolated storage before any multi-user deployment.

