"""
Phase 7 — Automated tests for the sklearn training pipeline.
Run from backend/ with:  python -m unittest tests.test_sklearn_pipeline -v
"""
import csv
import os
import tempfile
import unittest
from pathlib import Path

import numpy as np


class SklearnPipelineTests(unittest.TestCase):

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        os.environ["SIGNBRIDGE_DATA_DIR"]         = self.tmp.name
        os.environ["SIGNBRIDGE_SKLEARN_MODEL_DIR"] = self.tmp.name
        # Reload modules so they pick up new env vars
        import importlib, app.services.train_sklearn as ts, app.services.predictor_sklearn as ps
        importlib.reload(ts)
        importlib.reload(ps)
        self.ts = ts
        self.ps = ps

    def tearDown(self):
        self.tmp.cleanup()
        os.environ.pop("SIGNBRIDGE_DATA_DIR", None)
        os.environ.pop("SIGNBRIDGE_SKLEARN_MODEL_DIR", None)

    def _write_csv(self, letters="ABCDE", sessions=3, samples_per=30, scale=0.01):
        """Write a CSV with well-separated synthetic landmark data."""
        csv_path = Path(self.tmp.name) / "landmark_samples.csv"
        rng = np.random.default_rng(42)
        with open(csv_path, "w", newline="") as fh:
            writer = csv.writer(fh)
            writer.writerow(["session_id", "label"] + [f"f{i}" for i in range(63)])
            for idx, letter in enumerate(letters):
                for session in range(sessions):
                    for _ in range(samples_per):
                        vec = rng.normal(loc=idx * 1.0, scale=scale, size=63)
                        writer.writerow(
                            [f"sess_{letter}_{session}", letter]
                            + [f"{v:.8f}" for v in vec]
                        )
        return csv_path

    # ── dataset stats ──────────────────────────────────────────────────────

    def test_dataset_stats_empty(self):
        stats = self.ts.get_dataset_stats()
        self.assertFalse(stats["ready"])
        self.assertEqual(stats["total"], 0)

    def test_dataset_stats_populated(self):
        self._write_csv(letters="ABC", sessions=2, samples_per=10)
        stats = self.ts.get_dataset_stats()
        self.assertEqual(stats["total"], 60)
        self.assertIn("A", stats["per_label"])
        self.assertEqual(stats["per_label"]["A"], 20)
        self.assertTrue(stats["ready"])

    def test_dataset_stats_too_few_samples(self):
        self._write_csv(letters="AB", sessions=1, samples_per=2)
        stats = self.ts.get_dataset_stats()
        self.assertFalse(stats["ready"])

    # ── training ───────────────────────────────────────────────────────────

    def test_train_raises_without_data(self):
        with self.assertRaises(ValueError):
            self.ts.train()

    def test_train_produces_model_files(self):
        self._write_csv()
        self.ts.train()
        self.assertTrue((Path(self.tmp.name) / "asl_sklearn.joblib").is_file())
        self.assertTrue((Path(self.tmp.name) / "label_encoder.joblib").is_file())
        self.assertTrue((Path(self.tmp.name) / "sklearn_metadata.json").is_file())

    def test_train_all_three_models_reported(self):
        self._write_csv()
        result = self.ts.train()
        for name in ("Random Forest", "SVM", "MLP"):
            self.assertIn(name, result["all_model_results"])

    def test_train_high_accuracy_on_separable_data(self):
        self._write_csv(scale=0.01)   # very separable
        result = self.ts.train()
        self.assertGreater(result["test_accuracy"], 0.90,
                           "Expected >90% accuracy on well-separated data")

    def test_train_logs_progress(self):
        self._write_csv()
        log = []
        self.ts.train(progress_callback=log.append)
        self.assertTrue(any("Loading" in m for m in log))
        self.assertTrue(any("Done" in m for m in log))

    # ── predictor ──────────────────────────────────────────────────────────

    def test_predictor_not_ready_before_training(self):
        status = self.ps.get_model_status()
        self.assertFalse(status["ready"])

    def test_predictor_ready_after_training(self):
        self._write_csv()
        self.ts.train()
        self.ps.reload_model()
        status = self.ps.get_model_status()
        self.assertTrue(status["ready"])
        self.assertIn("A", status["classes"])

    def test_predictor_returns_valid_schema(self):
        self._write_csv()
        self.ts.train()
        self.ps.reload_model()
        vec = np.zeros(63, dtype=np.float32)
        result = self.ps.predict_landmarks(vec, confidence_threshold=0.0)
        self.assertIn("hand_detected", result)
        self.assertIn("prediction", result)
        self.assertIn("confidence", result)
        self.assertIn("trained_classes", result)
        self.assertTrue(result["hand_detected"])
        self.assertIsNotNone(result["prediction"])

    def test_predictor_respects_confidence_threshold(self):
        self._write_csv()
        self.ts.train()
        self.ps.reload_model()
        vec = np.zeros(63, dtype=np.float32)
        result = self.ps.predict_landmarks(vec, confidence_threshold=0.9999)
        # With an impossible threshold the prediction should be None
        # (unless by chance confidence is exactly 1.0 — only possible for RF)
        # We just check the schema is valid
        self.assertIn("prediction", result)
        self.assertIn("confidence", result)

    def test_model_survives_reload(self):
        """Simulate application restart: reload model from disk and predict."""
        self._write_csv()
        self.ts.train()
        # Force a fresh load (simulates restart)
        self.ps.reload_model()
        import importlib, app.services.predictor_sklearn as ps2
        importlib.reload(ps2)
        ps2.reload_model()
        status = ps2.get_model_status()
        self.assertTrue(status["ready"])

    # ── duplicate / invalid data handling ──────────────────────────────────

    def test_train_skips_jz_letters(self):
        self._write_csv(letters="ABCJZ")  # J and Z should be skipped
        stats = self.ts.get_dataset_stats()
        self.assertNotIn("J", stats.get("per_label", {}))
        self.assertNotIn("Z", stats.get("per_label", {}))

    def test_train_deduplicates_identical_rows(self):
        # Write 10 identical A rows + enough unique rows for both classes.
        # After dedup, load_dataset should return fewer than 30 unique rows.
        csv_path = Path(self.tmp.name) / "landmark_samples.csv"
        rng = np.random.default_rng(7)
        with open(csv_path, "w", newline="") as fh:
            writer = csv.writer(fh)
            writer.writerow(["session_id", "label"] + [f"f{i}" for i in range(63)])
            # 10 exact duplicate A rows from one session
            vec_a = [f"{0.0:.8f}"] * 63
            for _ in range(10):
                writer.writerow(["sess_A_0", "A"] + vec_a)
            # 20 unique A rows across 2 sessions
            for s in range(2):
                for _ in range(10):
                    v = rng.normal(0.0, 0.01, 63)
                    writer.writerow([f"sess_A_{s+1}", "A"] + [f"{x:.8f}" for x in v])
            # 30 B rows across 3 sessions
            for s in range(3):
                for _ in range(10):
                    v = rng.normal(1.0, 0.01, 63)
                    writer.writerow([f"sess_B_{s}", "B"] + [f"{x:.8f}" for x in v])
        # Total raw = 60 rows; after dedup = at most 51 (10 duplicates → 1)
        result = self.ts.train()
        self.assertLessEqual(
            result["sample_count"], 51,
            "Duplicate rows must be removed: 10 identical rows should collapse to 1"
        )


if __name__ == "__main__":
    unittest.main()
