# Architecture

```mermaid
flowchart LR
  Browser[React workspace] -->|temporary JPEG frame| API[FastAPI]
  API --> CV[OpenCV image decoding]
  CV --> MP[MediaPipe Hands]
  MP -->|21 normalized landmarks| Model[Locally trained TensorFlow classifier]
  Model -->|supported letter + confidence| Browser
  Browser -->|explicitly saved text| API
  API --> DB[(SQLite translation history)]
  Browser -->|short-lived audio recording| API
  API -->|local multilingual transcription| Whisper[Offline Whisper model]
  API -->|HttpOnly session cookie| Browser
  Browser -->|explicit labeled sample| Collector[Landmark collector]
  Collector -->|landmarks + class + session ID| CSV[(Local sample CSV)]
  CSV --> Train[Grouped train / validation / test]
  Train --> Model
```

The browser requests camera permission, downsizes frames, and sends a frame to the API while recognition is active. The API decodes the image, detects one hand, normalizes the wrist-relative coordinates, and runs an installed model. It does not save inference frames. The collection endpoint accepts a frame only after a user action and writes landmark values, a label, and a collection-session ID; it discards image bytes.

The classifier reports only labels present in the model metadata. A missing model, missing hand, or low-confidence result never becomes a guessed letter. J and Z are excluded because they require motion, which a single-frame handshape classifier cannot recognize.

Local username/password accounts and hashed session tokens are stored in SQLite. Passwords are PBKDF2-hashed; each account sees only its own saved translations and statistics. Theme, confidence, speech rate, and selected camera preferences are stored in browser local storage.

Dictation records audio only while the user has recording enabled. On stop, the browser sends the temporary recording to the loopback API, where a multilingual Whisper model transcribes it locally on the CPU. The model is downloaded on first use and then works offline; recordings are not retained. Speaking a password is optional and may be overheard, so only use it in a private place. Speech playback continues to use browser speech synthesis.
