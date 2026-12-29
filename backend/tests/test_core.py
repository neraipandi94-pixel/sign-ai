import io
import tempfile
import unittest
import wave
from pathlib import Path

import numpy as np
from fastapi import HTTPException
from starlette.requests import Request

from app.database import database
from app.models.schemas import TranslationCreate
from app.routes.history import create_history, list_history
from app.routes.statistics import get_statistics
from app.services.landmarks import normalize_landmarks
from app.services.auth import (
    SESSION_COOKIE,
    authenticate_user,
    create_session,
    delete_session,
    get_current_user,
    register_user,
)
from app.services.speech import _decode_audio


class LandmarkNormalizationTests(unittest.TestCase):
    def test_normalizes_wrist_origin_and_maximum_hand_extent(self):
        points = np.zeros((21, 3), dtype=np.float32)
        points[0] = [0.4, 0.5, 0.1]
        points[1] = [0.6, 0.3, -0.1]

        normalized = normalize_landmarks(points)

        np.testing.assert_array_equal(normalized[0], np.zeros(3, dtype=np.float32))
        self.assertAlmostEqual(float(np.max(np.abs(normalized))), 1.0)

    def test_rejects_degenerate_landmarks(self):
        with self.assertRaises(ValueError):
            normalize_landmarks(np.zeros((21, 3), dtype=np.float32))


class DatabaseTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.original_data_dir = database.DATA_DIR
        self.original_database_path = database.DATABASE_PATH
        database.DATA_DIR = Path(self.temp_dir.name)
        database.DATABASE_PATH = database.DATA_DIR / "test.db"
        database.initialize_database()

    def tearDown(self):
        database.DATA_DIR = self.original_data_dir
        database.DATABASE_PATH = self.original_database_path
        self.temp_dir.cleanup()

    def test_translation_round_trip_uses_parameterized_sql(self):
        text = "hello'); DROP TABLE translations; --"
        with database.database_connection() as connection:
            connection.execute("INSERT INTO translations(text) VALUES (?)", (text,))
            row = connection.execute("SELECT text FROM translations").fetchone()

        self.assertEqual(row["text"], text)
        with database.database_connection() as connection:
            self.assertEqual(connection.execute("SELECT COUNT(*) FROM translations").fetchone()[0], 1)


class AccountTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.original_data_dir = database.DATA_DIR
        self.original_database_path = database.DATABASE_PATH
        database.DATA_DIR = Path(self.temp_dir.name)
        database.DATABASE_PATH = database.DATA_DIR / "accounts.db"
        database.initialize_database()

    def tearDown(self):
        database.DATA_DIR = self.original_data_dir
        database.DATABASE_PATH = self.original_database_path
        self.temp_dir.cleanup()

    def test_password_authentication_and_session_logout(self):
        user = register_user("practice_user", "a long secret passphrase")
        self.assertEqual(authenticate_user("PRACTICE_USER", "a long secret passphrase")["id"], user["id"])
        with self.assertRaises(HTTPException) as error:
            authenticate_user("practice_user", "wrong password")
        self.assertEqual(error.exception.status_code, 401)

        token, _ = create_session(user["id"])
        request = Request({
            "type": "http",
            "headers": [(b"cookie", f"{SESSION_COOKIE}={token}".encode("ascii"))],
        })
        self.assertEqual(get_current_user(request)["id"], user["id"])
        delete_session(request)
        with self.assertRaises(HTTPException):
            get_current_user(request)

    def test_translation_history_is_private_to_each_account(self):
        first = register_user("first_account", "first account passphrase")
        second = register_user("second_account", "second account passphrase")
        create_history(TranslationCreate(text="private phrase"), first)

        self.assertEqual([item.text for item in list_history(50, first)], ["private phrase"])
        self.assertEqual(list_history(50, second), [])
        self.assertEqual(get_statistics(first)["translation_count"], 1)
        self.assertEqual(get_statistics(second)["translation_count"], 0)


class SpeechAudioTests(unittest.TestCase):
    def test_decodes_browser_audio_to_mono_16khz_float_samples(self):
        samples = (np.sin(np.arange(16_000) * 2 * np.pi * 440 / 16_000) * 12_000).astype("<i2")
        encoded = io.BytesIO()
        with wave.open(encoded, "wb") as recording:
            recording.setnchannels(1)
            recording.setsampwidth(2)
            recording.setframerate(16_000)
            recording.writeframes(samples.tobytes())

        decoded = _decode_audio(encoded.getvalue())

        self.assertEqual(decoded.shape, (16_000,))
        self.assertEqual(decoded.dtype, np.float32)
        self.assertTrue(np.all(np.isfinite(decoded)))


if __name__ == "__main__":
    unittest.main()
