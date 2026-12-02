"""
Qelixa sunucusu (Render) — Cloudflare Worker'ın arkasındaki küçük Python servisi.

    GET  /health                                              -> {"ok": true, "engine": "edge-tts", ...}
    POST /speak   {"text", "voice", "rate"}                    -> audio/mpeg (Microsoft Edge neural sesi, edge-tts)
    POST /report  {"reason", "source", "translated", ...}      -> {"ok": true}  (MongoDB'ye kaydedilir, 90 gün sonra silinir)

Uygulama bu servise doğrudan değil, Cloudflare Worker üzerinden ulaşır (/v1/speak, /v1/report).
Python standart kütüphanesi + edge-tts + pymongo; Render'ın ücretsiz planında çalışır.

Ortam değişkenleri:
    PORT                 Render verir (varsayılan 8080)
    SERVER_KEY           Worker ile ortak gizli anahtar (X-Server-Key başlığı). Render Blueprint otomatik üretir.
    MONGODB_URI          MongoDB Atlas bağlantı adresi (çeviri bildirimleri için)
    MONGODB_DB           Veritabanı adı (varsayılan "qelixa")
    REPORT_TTL_DAYS      Bildirimlerin saklanma süresi, gün (varsayılan 90; MongoDB TTL index ile otomatik silinir)
    RATE_LIMIT_PER_MIN   IP başına dakikalık istek sınırı (varsayılan 60)
"""
from __future__ import annotations

import asyncio
import hmac
import json
import os
import re
import threading
import time
from collections import defaultdict, deque
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

MAX_CHARS = 3000
MAX_BODY = 32 * 1024
REPORT_REASONS = ("wrong", "offensive", "other")
SYNTH_TIMEOUT = 45.0
VOICE_PATTERN = re.compile(r"^[a-z]{2,3}-[A-Z]{2}-[A-Za-z]+Neural$")


class ApiError(Exception):
    def __init__(self, status: int, code: str, message: str):
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message


def edge_tts_version() -> str | None:
    try:
        import edge_tts  # noqa: PLC0415 — imported lazily so /health works even if it is broken

        return str(getattr(edge_tts, "__version__", "unknown"))
    except Exception:  # pragma: no cover - only when the dependency is missing
        return None


def validate(body: object) -> tuple[str, str, int]:
    """Returns (text, voice, rate) or raises ApiError."""
    if not isinstance(body, dict):
        raise ApiError(400, "INVALID_REQUEST", "JSON nesnesi bekleniyor.")
    text = body.get("text")
    voice = body.get("voice")
    rate = body.get("rate", 0)
    if not isinstance(text, str) or not text.strip():
        raise ApiError(400, "EMPTY_TEXT", "Okunacak metin boş olamaz.")
    text = text.strip()
    if len(text) > MAX_CHARS:
        raise ApiError(413, "TEXT_TOO_LONG", f"Tek seferde en fazla {MAX_CHARS} karakter okunabilir.")
    if not isinstance(voice, str) or not VOICE_PATTERN.match(voice):
        raise ApiError(422, "UNSUPPORTED_LANGUAGE", "Geçersiz ses adı.")
    if isinstance(rate, bool) or not isinstance(rate, (int, float)):
        rate = 0
    rate = int(max(-50, min(50, round(rate))))
    return text, voice, rate


def classify(exc: BaseException) -> ApiError:
    """Maps edge-tts / network failures to API errors without importing aiohttp."""
    name = type(exc).__name__
    if isinstance(exc, (asyncio.TimeoutError, TimeoutError)):
        return ApiError(504, "TIMEOUT", "Ses servisi zamanında yanıt vermedi.")
    if name == "NoAudioReceived":
        return ApiError(502, "MALFORMED_RESPONSE", "Microsoft ses döndürmedi.")
    if name == "WSServerHandshakeError" and getattr(exc, "status", None) == 403:
        return ApiError(502, "UPSTREAM_ERROR", "Microsoft isteği reddetti (edge-tts güncellenmeli olabilir).")
    if name in ("ClientConnectorError", "ClientConnectionError", "ServerDisconnectedError"):
        return ApiError(502, "UPSTREAM_ERROR", "Microsoft ses servisine bağlanılamadı.")
    return ApiError(502, "UPSTREAM_ERROR", "Ses üretilemedi.")


async def synthesize(text: str, voice: str, rate: int) -> bytes:
    import edge_tts  # noqa: PLC0415

    communicate = edge_tts.Communicate(text=text, voice=voice, rate=f"{rate:+d}%")
    buf = bytearray()
    async for chunk in communicate.stream():
        if chunk.get("type") == "audio" and chunk.get("data"):
            buf.extend(chunk["data"])
    if not buf:
        raise ApiError(502, "MALFORMED_RESPONSE", "Microsoft ses döndürmedi.")
    return bytes(buf)


def _clip(v: object, n: int) -> str:
    return v.strip()[:n] if isinstance(v, str) else ""


def _lang(v: object) -> str:
    return v.strip().lower() if isinstance(v, str) and re.fullmatch(r"[A-Za-z]{2,3}", v.strip()) else "?"


def validate_report(body: object) -> dict:
    """Returns the document to store. Holds no IP address or device identifier."""
    if not isinstance(body, dict):
        raise ApiError(400, "INVALID_REQUEST", "JSON nesnesi bekleniyor.")
    reason = body.get("reason")
    if reason not in REPORT_REASONS:
        raise ApiError(400, "INVALID_REQUEST", "Bildirim nedeni seçilmeli.")
    source = _clip(body.get("source"), 4000)
    translated = _clip(body.get("translated"), 6000)
    if not source and not translated:
        raise ApiError(400, "EMPTY_TEXT", "Bildirilecek çeviri boş.")
    return {
        "reason": reason,
        "sourceLang": _lang(body.get("sourceLang")),
        "targetLang": _lang(body.get("targetLang")),
        "source": source,
        "translated": translated,
        "note": _clip(body.get("note"), 500),
        "app": _clip(body.get("app"), 20),
    }


class MemoryReportStore:
    """Used by the tests (and as a stand-in when no database is configured in development)."""

    kind = "memory"

    def __init__(self) -> None:
        self.items: list[dict] = []

    def insert(self, doc: dict) -> None:
        self.items.append(doc)


class MongoReportStore:
    """Reports collection with a TTL index, so MongoDB itself deletes old reports."""

    kind = "mongodb"

    def __init__(self, uri: str, db_name: str, ttl_days: int) -> None:
        self.uri = uri
        self.db_name = db_name
        self.ttl_seconds = max(1, ttl_days) * 86400
        self._collection = None
        self._lock = threading.Lock()

    def _get(self):
        with self._lock:
            if self._collection is None:
                from pymongo import ASCENDING, MongoClient  # noqa: PLC0415 — lazy: speech keeps working without a DB
                from pymongo.errors import OperationFailure  # noqa: PLC0415

                client = MongoClient(self.uri, serverSelectionTimeoutMS=6000, connectTimeoutMS=6000, appname="qelixa-server")
                db = client[self.db_name]
                col = db["reports"]
                try:
                    col.create_index([("createdAt", ASCENDING)], expireAfterSeconds=self.ttl_seconds, name="ttl_createdAt")
                except OperationFailure:
                    # The index exists with another lifetime: update it in place.
                    db.command("collMod", "reports", index={"name": "ttl_createdAt", "expireAfterSeconds": self.ttl_seconds})
                self._collection = col
            return self._collection

    def insert(self, doc: dict) -> None:
        self._get().insert_one(doc)


def store_from_env() -> MongoReportStore | None:
    uri = os.environ.get("MONGODB_URI", "").strip()
    if not uri:
        return None
    ttl = int(os.environ.get("REPORT_TTL_DAYS", "90") or 90)
    return MongoReportStore(uri, os.environ.get("MONGODB_DB", "qelixa").strip() or "qelixa", ttl)


class RateLimiter:
    def __init__(self, per_minute: int):
        self.per_minute = per_minute
        self.hits: dict[str, deque[float]] = defaultdict(deque)
        self.lock = threading.Lock()

    def allow(self, key: str, now: float | None = None) -> bool:
        if self.per_minute <= 0:
            return True
        t = time.monotonic() if now is None else now
        with self.lock:
            q = self.hits[key]
            while q and t - q[0] > 60:
                q.popleft()
            if len(q) >= self.per_minute:
                return False
            q.append(t)
            if len(self.hits) > 5000:  # forget idle clients
                for k in [k for k, v in self.hits.items() if not v or t - v[-1] > 60][:2500]:
                    self.hits.pop(k, None)
            return True


class Handler(BaseHTTPRequestHandler):
    server_version = "qelixa-server/1.0"
    protocol_version = "HTTP/1.1"
    key: str = ""
    limiter = RateLimiter(60)
    store: MongoReportStore | MemoryReportStore | None = None

    def log_message(self, fmt: str, *args: object) -> None:  # keep Render logs short
        if os.environ.get("VOICE_DEBUG"):
            super().log_message(fmt, *args)

    def _send(self, status: int, body: bytes, content_type: str) -> None:
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def _json(self, status: int, data: dict) -> None:
        self._send(status, json.dumps(data, ensure_ascii=False).encode("utf-8"), "application/json; charset=utf-8")

    def _error(self, err: ApiError) -> None:
        self._json(err.status, {"ok": False, "error": {"code": err.code, "message": err.message}})

    def _client(self) -> str:
        fwd = self.headers.get("X-Forwarded-For", "")
        return (fwd.split(",")[0].strip() or self.client_address[0]) if fwd else self.client_address[0]

    def do_HEAD(self) -> None:  # noqa: N802
        self.do_GET()

    def do_GET(self) -> None:  # noqa: N802
        path = self.path.split("?", 1)[0].rstrip("/") or "/"
        if path in ("/", "/health"):
            version = edge_tts_version()
            self._json(
                200,
                {
                    "ok": version is not None,
                    "service": "qelixa-server",
                    "engine": "edge-tts",
                    "edgeTts": version,
                    "reports": self.store.kind if self.store else "off",
                },
            )
            return
        self._error(ApiError(404, "NOT_FOUND", "Adres bulunamadı."))

    def _read_json(self) -> object:
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0 or length > MAX_BODY:
            raise ApiError(413 if length > MAX_BODY else 400, "INVALID_REQUEST", "Geçersiz istek boyutu.")
        try:
            return json.loads(self.rfile.read(length).decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise ApiError(400, "INVALID_REQUEST", "Geçersiz JSON.") from exc

    def do_POST(self) -> None:  # noqa: N802
        path = self.path.split("?", 1)[0].rstrip("/")
        if path not in ("/speak", "/report"):
            self._error(ApiError(404, "NOT_FOUND", "Adres bulunamadı."))
            return
        try:
            if self.key and not hmac.compare_digest(self.headers.get("X-Server-Key", ""), self.key):
                raise ApiError(401, "UNAUTHORIZED", "Geçersiz sunucu anahtarı.")
            if not self.limiter.allow(self._client()):
                raise ApiError(429, "RATE_LIMITED", "Çok fazla istek. Biraz sonra tekrar deneyin.")
            body = self._read_json()
            if path == "/report":
                self._report(body)
                return
            text, voice, rate = validate(body)
            try:
                audio = asyncio.run(asyncio.wait_for(synthesize(text, voice, rate), SYNTH_TIMEOUT))
            except ApiError:
                raise
            except BaseException as exc:  # noqa: BLE001 — every library failure becomes a clean JSON error
                if isinstance(exc, (KeyboardInterrupt, SystemExit)):
                    raise
                raise classify(exc) from exc
            self._send(200, audio, "audio/mpeg")
        except ApiError as err:
            self._error(err)

    def _report(self, body: object) -> None:
        doc = validate_report(body)
        if self.store is None:
            raise ApiError(503, "NOT_CONFIGURED", "Bildirim veritabanı ayarlanmadı (MONGODB_URI).")
        doc["createdAt"] = datetime.now(timezone.utc)
        try:
            self.store.insert(doc)
        except Exception as exc:  # noqa: BLE001
            raise ApiError(502, "UPSTREAM_ERROR", "Bildirim kaydedilemedi.") from exc
        self._json(201, {"ok": True})


def make_server(
    port: int,
    key: str = "",
    per_minute: int = 60,
    host: str = "0.0.0.0",
    store: MongoReportStore | MemoryReportStore | None = None,
) -> ThreadingHTTPServer:
    handler = type("BoundHandler", (Handler,), {"key": key, "limiter": RateLimiter(per_minute), "store": store})
    server = ThreadingHTTPServer((host, port), handler)
    server.daemon_threads = True
    return server


def main() -> None:
    port = int(os.environ.get("PORT", "8080"))
    key = os.environ.get("SERVER_KEY", "").strip()
    per_minute = int(os.environ.get("RATE_LIMIT_PER_MIN", "60") or 60)
    store = store_from_env()
    server = make_server(port, key, per_minute, store=store)
    print(
        f"qelixa-server listening on :{port} (edge-tts {edge_tts_version()}, key {'on' if key else 'OFF'}, reports {store.kind if store else 'off'})",
        flush=True,
    )
    server.serve_forever()


if __name__ == "__main__":
    main()
