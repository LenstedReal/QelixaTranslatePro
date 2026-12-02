"""Tests for the voice service with a fake edge_tts module (no network)."""
import asyncio
import json
import os
import sys
import threading
import types
import unittest
import urllib.error
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

calls: list[dict] = []
mode = {"value": "ok"}


class NoAudioReceived(Exception):
    pass


class WSServerHandshakeError(Exception):
    def __init__(self, status: int):
        super().__init__(f"{status}, message='Invalid response status'")
        self.status = status


class Communicate:
    def __init__(self, text: str, voice: str, rate: str = "+0%", **kw):
        calls.append({"text": text, "voice": voice, "rate": rate})

    async def stream(self):
        m = mode["value"]
        if m == "blocked":
            raise WSServerHandshakeError(403)
        if m == "noaudio":
            raise NoAudioReceived("No audio was received.")
        if m == "slow":
            await asyncio.sleep(5)
        yield {"type": "WordBoundary", "offset": 0}
        yield {"type": "audio", "data": b"ID3fake-mp3-"}
        yield {"type": "audio", "data": b"frames"}


fake = types.ModuleType("edge_tts")
fake.Communicate = Communicate
fake.__version__ = "7.3.1-test"
sys.modules["edge_tts"] = fake

import server  # noqa: E402


class VoiceServiceTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.store = server.MemoryReportStore()
        cls.srv = server.make_server(0, key="", per_minute=1000, host="127.0.0.1", store=cls.store)
        cls.port = cls.srv.server_address[1]
        threading.Thread(target=cls.srv.serve_forever, daemon=True).start()
        cls.keyed = server.make_server(0, key="s3cret", per_minute=2, host="127.0.0.1")
        cls.kport = cls.keyed.server_address[1]
        threading.Thread(target=cls.keyed.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        for srv in (cls.srv, cls.keyed):
            srv.shutdown()
            srv.server_close()

    def setUp(self):
        calls.clear()
        mode["value"] = "ok"
        server.SYNTH_TIMEOUT = 45.0

    def req(self, path, body=None, port=None, headers=None, raw=None):
        data = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
        r = urllib.request.Request(
            f"http://127.0.0.1:{port or self.port}{path}",
            data=data,
            method="POST" if data is not None else "GET",
            headers={"Content-Type": "application/json", **(headers or {})},
        )
        try:
            with urllib.request.urlopen(r, timeout=10) as res:
                return res.status, res.headers.get("Content-Type"), res.read()
        except urllib.error.HTTPError as e:
            return e.code, e.headers.get("Content-Type"), e.read()

    def test_health_reports_edge_tts_version(self):
        status, ctype, body = self.req("/health")
        self.assertEqual(status, 200)
        data = json.loads(body)
        self.assertTrue(data["ok"])
        self.assertEqual(data["engine"], "edge-tts")
        self.assertEqual(data["edgeTts"], "7.3.1-test")
        self.assertEqual(data["reports"], "memory")

    def test_speak_returns_mp3_and_passes_voice_and_rate(self):
        status, ctype, body = self.req("/speak", {"text": "  Merhaba dünya  ", "voice": "tr-TR-EmelNeural", "rate": -25})
        self.assertEqual(status, 200)
        self.assertEqual(ctype, "audio/mpeg")
        self.assertEqual(body, b"ID3fake-mp3-frames")
        self.assertEqual(calls, [{"text": "Merhaba dünya", "voice": "tr-TR-EmelNeural", "rate": "-25%"}])

    def test_rate_is_clamped_and_formatted(self):
        self.req("/speak", {"text": "Hi", "voice": "en-US-GuyNeural", "rate": 90})
        self.req("/speak", {"text": "Hi", "voice": "en-US-GuyNeural"})
        self.req("/speak", {"text": "Hi", "voice": "en-US-GuyNeural", "rate": True})
        self.assertEqual([c["rate"] for c in calls], ["+50%", "+0%", "+0%"])

    def test_validation(self):
        cases = [
            ({"text": "", "voice": "tr-TR-EmelNeural"}, 400, "EMPTY_TEXT"),
            ({"text": "a" * 3001, "voice": "tr-TR-EmelNeural"}, 413, "TEXT_TOO_LONG"),
            ({"text": "hi", "voice": "<script>"}, 422, "UNSUPPORTED_LANGUAGE"),
            ({"text": "hi"}, 422, "UNSUPPORTED_LANGUAGE"),
            ([1, 2], 400, "INVALID_REQUEST"),
        ]
        for body, status, code in cases:
            s, _, b = self.req("/speak", body)
            self.assertEqual(s, status, body)
            self.assertEqual(json.loads(b)["error"]["code"], code)
        s, _, b = self.req("/speak", raw=b"{broken")
        self.assertEqual(s, 400)
        self.assertEqual(calls, [])

    def test_microsoft_errors_become_clean_json(self):
        for m, status, code in [("blocked", 502, "UPSTREAM_ERROR"), ("noaudio", 502, "MALFORMED_RESPONSE")]:
            mode["value"] = m
            s, ctype, b = self.req("/speak", {"text": "Merhaba", "voice": "tr-TR-EmelNeural"})
            self.assertEqual(s, status)
            self.assertIn("json", ctype)
            self.assertEqual(json.loads(b)["error"]["code"], code)

    def test_timeout(self):
        mode["value"] = "slow"
        server.SYNTH_TIMEOUT = 0.2
        s, _, b = self.req("/speak", {"text": "Merhaba", "voice": "tr-TR-EmelNeural"})
        self.assertEqual(s, 504)
        self.assertEqual(json.loads(b)["error"]["code"], "TIMEOUT")

    def test_key_and_rate_limit(self):
        body = {"text": "Merhaba", "voice": "tr-TR-EmelNeural"}
        s, _, _ = self.req("/speak", body, port=self.kport)
        self.assertEqual(s, 401)
        s1, _, _ = self.req("/speak", body, port=self.kport, headers={"X-Server-Key": "s3cret"})
        s2, _, _ = self.req("/speak", body, port=self.kport, headers={"X-Server-Key": "s3cret"})
        s3, _, b3 = self.req("/speak", body, port=self.kport, headers={"X-Server-Key": "s3cret"})
        self.assertEqual((s1, s2, s3), (200, 200, 429))
        self.assertEqual(json.loads(b3)["error"]["code"], "RATE_LIMITED")

    def test_unknown_paths(self):
        self.assertEqual(self.req("/nope")[0], 404)
        self.assertEqual(self.req("/nope", {"a": 1})[0], 404)

    def test_report_is_stored_without_ip_or_device_id(self):
        self.store.items.clear()
        s, _, b = self.req(
            "/report",
            {"reason": "offensive", "source": " Hello ", "translated": "Merhaba", "sourceLang": "EN", "targetLang": "tr", "note": "x" * 900, "app": "1.0.0", "ip": "1.2.3.4"},
            headers={"X-Forwarded-For": "203.0.113.5"},
        )
        self.assertEqual(s, 201)
        self.assertEqual(json.loads(b), {"ok": True})
        doc = self.store.items[0]
        self.assertEqual(doc["reason"], "offensive")
        self.assertEqual(doc["source"], "Hello")
        self.assertEqual(doc["sourceLang"], "en")
        self.assertEqual(len(doc["note"]), 500)
        self.assertEqual(doc["createdAt"].tzinfo is not None, True)
        self.assertNotIn("ip", doc)
        self.assertNotIn("203.0.113.5", json.dumps(doc, default=str))

    def test_report_validation_and_missing_database(self):
        for body, code in [({"reason": "nope", "source": "a"}, "INVALID_REQUEST"), ({"reason": "wrong"}, "EMPTY_TEXT"), ("x", "INVALID_REQUEST")]:
            s, _, b = self.req("/report", body)
            self.assertEqual(s, 400)
            self.assertEqual(json.loads(b)["error"]["code"], code)
        no_db = server.make_server(0, host="127.0.0.1", store=None)
        threading.Thread(target=no_db.serve_forever, daemon=True).start()
        try:
            s, _, b = self.req("/report", {"reason": "wrong", "source": "a", "translated": "b"}, port=no_db.server_address[1])
            self.assertEqual(s, 503)
            self.assertEqual(json.loads(b)["error"]["code"], "NOT_CONFIGURED")
        finally:
            no_db.shutdown()
            no_db.server_close()

    def test_report_database_error(self):
        class Broken:
            kind = "mongodb"

            def insert(self, doc):
                raise RuntimeError("connection refused")

        broken = server.make_server(0, host="127.0.0.1", store=Broken())
        threading.Thread(target=broken.serve_forever, daemon=True).start()
        try:
            s, _, b = self.req("/report", {"reason": "wrong", "source": "a", "translated": "b"}, port=broken.server_address[1])
            self.assertEqual(s, 502)
            self.assertEqual(json.loads(b)["error"]["code"], "UPSTREAM_ERROR")
        finally:
            broken.shutdown()
            broken.server_close()

    def test_mongo_store_from_env(self):
        os.environ.pop("MONGODB_URI", None)
        self.assertIsNone(server.store_from_env())
        os.environ["MONGODB_URI"] = "mongodb+srv://u:p@cluster0.example.mongodb.net"
        os.environ["REPORT_TTL_DAYS"] = "30"
        try:
            st = server.store_from_env()
            self.assertEqual(st.kind, "mongodb")
            self.assertEqual(st.db_name, "qelixa")
            self.assertEqual(st.ttl_seconds, 30 * 86400)
        finally:
            os.environ.pop("MONGODB_URI", None)
            os.environ.pop("REPORT_TTL_DAYS", None)

    def test_rate_limiter_window(self):
        lim = server.RateLimiter(2)
        self.assertTrue(lim.allow("ip", now=0))
        self.assertTrue(lim.allow("ip", now=1))
        self.assertFalse(lim.allow("ip", now=2))
        self.assertTrue(lim.allow("ip", now=62))
        self.assertTrue(lim.allow("other", now=2))


if __name__ == "__main__":
    unittest.main()
