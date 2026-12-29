# Collecting data and training

SignBridge does not bundle a trained model or claim a measured accuracy. It starts with no supported classes until a model has been trained with your data.

## Collect landmark samples

1. Install the AI dependencies with Python 3.11 or 3.12 (see the root README).
2. Start the API and frontend.
3. Open **Live recognition**, grant camera access, choose a letter, and explicitly select **Capture sample**.
4. Repeat for each desired static alphabet class. Reload the page between independent recording sessions so samples receive different session IDs. J and Z are intentionally unavailable because they are motion-based.
5. Collect varied lighting, distance, hand orientation, and signers. A practical starting target is 50–100 samples per class across at least 5 sessions, but this is guidance, not a quality guarantee.

Only the selected label and 63 normalized landmark values are appended to `backend/data/landmark_samples.csv`. Webcam frames are processed in memory and discarded. This CSV is ignored by Git.

## Train and evaluate

From `backend/`, run:

```powershell
python -m app.services.train_model
```

The trainer uses group-disjoint splits keyed by collection session ID: 60% train, 20% validation, 20% test. It refuses to train if a class is missing from any split. If so, add that class across more independent sessions and retry. The TensorFlow dense classifier uses early stopping on validation accuracy. The trainer saves:

- `trained_models/asl_alphabet.keras`
- `trained_models/metadata.json` with the exact trained classes, held-out test accuracy, per-class report, confusion matrix, and split-session IDs.

Model files are ignored by Git by default because they are generated artifacts. Share a model only after reviewing its dataset permissions and evaluation quality. A held-out result is not a guarantee of real-world recognition performance.
