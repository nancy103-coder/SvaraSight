import base64
from unittest.mock import AsyncMock, patch
import httpx
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import app
from app.routers import assistant as assistant_router
from app.routers import vision as vision_router
from app.services.ocr_service import extract_structured_fields

client = TestClient(app)


def test_health_check_without_api_keys():
    response = client.get("/api/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert data["service"] == "SVARASIGHT API"
    assert data["ai_mode"] in ("local-fallback", "configured")
    assert "configured_providers" in data
    assert "ocr_available" in data


def test_capabilities_endpoint():
    response = client.get("/api/assistant/capabilities")
    assert response.status_code == 200
    data = response.json()
    assert len(data["languages"]) == 3
    assert len(data["modes"]) == 7


def test_assistant_query_all_languages():
    no_key_settings = Settings(gemini_api_key="", openai_api_key="", sarvam_api_key="")
    app.dependency_overrides[assistant_router.get_settings] = lambda: no_key_settings
    try:
        for lang in ("en", "hi", "kn"):
            response = client.post(
                "/api/assistant/query",
                json={
                    "prompt": "What is in front of me?",
                    "mode": "seeing_assistant",
                    "language": lang,
                },
            )
            assert response.status_code == 200
            data = response.json()
            assert data["language"] == lang
            assert data["mode"] == "seeing_assistant"
            assert data["spoken_response"]
            assert data["response_source"] in ("ai", "local-fallback")
            assert len(data["action_hints"]) > 0
    finally:
        app.dependency_overrides.clear()


def test_assistant_query_with_ocr_context():
    response = client.post(
        "/api/assistant/query",
        json={
            "prompt": "What is the total?",
            "mode": "document_reader",
            "language": "en",
            "context": {
                "extracted_text": "Apollo Pharmacy\nDate: 12/03/2026\nGrand Total: Rs. 480",
                "extracted_fields": {"dates": ["12/03/2026"], "amounts": ["Rs. 480"]},
            },
        },
    )
    assert response.status_code == 200
    data = response.json()
    assert "480" in data["spoken_response"]


def test_assistant_query_rejects_whitespace():
    response = client.post(
        "/api/assistant/query",
        json={"prompt": "   ", "mode": "seeing_assistant", "language": "en"},
    )
    assert response.status_code == 400
    data = response.json()
    assert data["error"]["code"] == "HTTP_400"


def test_vision_upload_success_and_validation():
    png_bytes = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR"
    response = client.post(
        "/api/vision/upload",
        files={"file": ("scene.png", png_bytes, "image/png")},
        data={"mode": "document_reader", "language": "en", "question": "Read any text"},
    )
    assert response.status_code == 200
    data = response.json()
    assert data["filename"] == "scene.png"
    assert data["mode"] == "document_reader"
    assert data["spoken_summary"]
    assert data["response_source"] in ("ai", "local-ocr", "unavailable")

    bad_response = client.post(
        "/api/vision/upload",
        files={"file": ("notes.txt", b"hello", "text/plain")},
        data={"mode": "seeing_assistant", "language": "en"},
    )
    assert bad_response.status_code == 415
    assert bad_response.json()["error"]["code"] == "HTTP_415"


def test_ocr_structured_field_extraction_without_fabrication():
    sample = "BMTC BUS 500D\nDate: 14-05-2026\nMRP: ₹125.50\nExpiry: 10/2027"
    fields = extract_structured_fields(sample)
    assert "14-05-2026" in fields["dates"]
    assert "₹125.50" in fields["amounts"]
    assert "500D" in fields["number_tokens"]
    assert len(fields["key_lines"]) >= 2

    empty_fields = extract_structured_fields("Hello world without numbers")
    assert "dates" not in empty_fields
    assert "amounts" not in empty_fields


def test_safety_analyze_multilingual_and_india_patterns():
    for lang in ("en", "hi", "kn"):
        response = client.post(
            "/api/safety/analyze",
            json={
                "message": "URGENT: Your SBI bank account is blocked. Install AnyDesk APK and share OTP at http://bit.ly/fake-kyc",
                "language": lang,
            },
        )
        assert response.status_code == 200
        data = response.json()
        assert data["language"] == lang
        assert data["risk_level"] == "HIGH RISK"
        assert len(data["indicators"]) >= 3
        assert data["disclaimer"]


def test_gemini_vision_sends_image_bytes_and_supports_cached_followup():
    captured_urls = []
    captured_payloads = []
    captured_headers = []

    class _FakeResp:
        status_code = 200

        def __init__(self, text):
            self._text = text

        def json(self):
            return {
                "candidates": [
                    {"content": {"parts": [{"text": self._text}]}}
                ]
            }

    async def fake_post(self, url, headers=None, json=None):
        captured_urls.append(url)
        captured_headers.append(headers or {})
        captured_payloads.append(json or {})
        reply = (
            "A bottle of water on a wooden desk with price Rs. 20."
            if len(captured_payloads) == 1
            else "The visible price on the bottle label is Rs. 20."
        )
        return _FakeResp(reply)

    png_bytes = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDRfake_image_data"
    fake_settings = Settings(gemini_api_key="test-fake-key-never-real", gemini_model="gemini-3.5-flash-lite")
    app.dependency_overrides[vision_router.get_settings] = lambda: fake_settings
    app.dependency_overrides[assistant_router.get_settings] = lambda: fake_settings

    try:
        with patch("app.services.ai_provider.httpx.AsyncClient.post", new=fake_post):
            upload_resp = client.post(
                "/api/vision/upload",
                files={"file": ("bottle.jpg", png_bytes, "image/jpg")},
                data={"mode": "smart_shopping", "language": "en", "question": "What is this product?"},
            )
            assert upload_resp.status_code == 200
            upload_data = upload_resp.json()
            assert upload_data["response_source"] == "ai"
            assert upload_data["ai_available"] is True
            assert upload_data["image_id"]
            assert "bottle of water" in upload_data["spoken_summary"].lower()

            # Verify actual image bytes and normalized MIME type were sent to Gemini
            assert "gemini-3.5-flash-lite:generateContent" in captured_urls[0]
            sent_parts = captured_payloads[0]["contents"][0]["parts"]
            inline = next(p["inline_data"] for p in sent_parts if "inline_data" in p)
            assert inline["mime_type"] == "image/jpeg"
            assert base64.b64decode(inline["data"]) == png_bytes
            assert captured_headers[0]["x-goog-api-key"] == "test-fake-key-never-real"

            # Follow-up question using image_id without re-uploading the image
            followup_resp = client.post(
                "/api/assistant/query",
                json={
                    "prompt": "What is the price?",
                    "mode": "smart_shopping",
                    "language": "en",
                    "context": {
                        "image_id": upload_data["image_id"],
                        "history": [{"role": "assistant", "text": upload_data["spoken_summary"]}],
                    },
                },
            )
            assert followup_resp.status_code == 200
            followup_data = followup_resp.json()
            assert followup_data["response_source"] == "ai"
            assert "rs. 20" in followup_data["spoken_response"].lower()
            assert len(captured_payloads) == 2
            followup_parts = captured_payloads[1]["contents"][0]["parts"]
            assert any("inline_data" in p for p in followup_parts)
    finally:
        app.dependency_overrides.clear()


def test_gemini_vision_error_handling_and_upload_limits():
    png_bytes = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR"
    fake_settings = Settings(gemini_api_key="test-invalid-key", max_upload_size_mb=1)
    app.dependency_overrides[vision_router.get_settings] = lambda: fake_settings

    class _ErrorResp:
        def __init__(self, code, msg):
            self.status_code = code
            self._msg = msg

        def json(self):
            return {"error": {"message": self._msg}}

    try:
        # 1. Invalid API key (HTTP 403)
        with patch(
            "app.services.ai_provider.httpx.AsyncClient.post",
            new=AsyncMock(return_value=_ErrorResp(403, "API key not valid")),
        ):
            r403 = client.post(
                "/api/vision/upload",
                files={"file": ("scene.png", png_bytes, "image/png")},
                data={"mode": "seeing_assistant", "language": "en"},
            )
            assert r403.status_code == 200
            d403 = r403.json()
            assert d403["ai_available"] is False
            assert "rejected" in (d403["disclaimer"] or "").lower()
            assert "test-invalid-key" not in str(d403)

        # 2. Rate limit (HTTP 429)
        with patch(
            "app.services.ai_provider.httpx.AsyncClient.post",
            new=AsyncMock(return_value=_ErrorResp(429, "Quota exceeded")),
        ):
            r429 = client.post(
                "/api/vision/upload",
                files={"file": ("scene.png", png_bytes, "image/png")},
                data={"mode": "seeing_assistant", "language": "en"},
            )
            assert r429.status_code == 200
            d429 = r429.json()
            assert "rate limit" in (d429["disclaimer"] or "").lower()

        # 3. Network failure
        with patch(
            "app.services.ai_provider.httpx.AsyncClient.post",
            new=AsyncMock(side_effect=httpx.ConnectError("Connection failed")),
        ):
            rnet = client.post(
                "/api/vision/upload",
                files={"file": ("scene.png", png_bytes, "image/png")},
                data={"mode": "seeing_assistant", "language": "en"},
            )
            assert rnet.status_code == 200
            dnet = rnet.json()
            assert "network error" in (dnet["disclaimer"] or "").lower()

        # 4. Network timeout
        with patch(
            "app.services.ai_provider.httpx.AsyncClient.post",
            new=AsyncMock(side_effect=httpx.TimeoutException("Request timed out")),
        ):
            rtimeout = client.post(
                "/api/vision/upload",
                files={"file": ("scene.png", png_bytes, "image/png")},
                data={"mode": "seeing_assistant", "language": "en"},
            )
            assert rtimeout.status_code == 200
            dtimeout = rtimeout.json()
            assert "timed out" in (dtimeout["disclaimer"] or "").lower()

        # 5. Invalid API key via HTTP 400
        with patch(
            "app.services.ai_provider.httpx.AsyncClient.post",
            new=AsyncMock(return_value=_ErrorResp(400, "API key not valid. Please pass a valid API key.")),
        ):
            r400 = client.post(
                "/api/vision/upload",
                files={"file": ("scene.png", png_bytes, "image/png")},
                data={"mode": "seeing_assistant", "language": "en"},
            )
            assert r400.status_code == 200
            d400 = r400.json()
            assert "rejected" in (d400["disclaimer"] or "").lower()

        # 6. Oversized image (HTTP 413)
        oversized = b"\x89PNG\r\n\x1a\n" + (b"0" * (1024 * 1024 + 16))
        r413 = client.post(
            "/api/vision/upload",
            files={"file": ("big.png", oversized, "image/png")},
            data={"mode": "seeing_assistant", "language": "en"},
        )
        assert r413.status_code == 413
    finally:
        app.dependency_overrides.clear()


def test_vision_upload_missing_api_key_reports_honestly():
    png_bytes = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR"
    no_key_settings = Settings(gemini_api_key="", openai_api_key="", sarvam_api_key="")
    app.dependency_overrides[vision_router.get_settings] = lambda: no_key_settings
    try:
        resp = client.post(
            "/api/vision/upload",
            files={"file": ("scene.png", png_bytes, "image/png")},
            data={"mode": "seeing_assistant", "language": "en"},
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["ai_available"] is False
        assert data["response_source"] in ("local-ocr", "unavailable")
        assert data["disclaimer"]
    finally:
        app.dependency_overrides.clear()


def test_gemini_vision_retries_transient_503_and_succeeds(caplog):
    png_bytes = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDRsecret_image_bytes"
    fake_settings = Settings(gemini_api_key="test-secret-key-do-not-log", gemini_model="gemini-3.5-flash-lite")
    app.dependency_overrides[vision_router.get_settings] = lambda: fake_settings
    attempts = 0

    class _Resp:
        def __init__(self, code, payload):
            self.status_code = code
            self._payload = payload

        def json(self):
            return self._payload

    async def fake_post(self, url, headers=None, json=None):
        nonlocal attempts
        attempts += 1
        if attempts == 1:
            return _Resp(503, {"error": {"message": "Model overloaded"}})
        return _Resp(200, {"candidates": [{"content": {"parts": [{"text": "A clear desk with a mug."}]}}]})

    sleep_mock = AsyncMock()
    try:
        with caplog.at_level("WARNING", logger="app.services.ai_provider"):
            with patch("app.services.ai_provider.httpx.AsyncClient.post", new=fake_post), patch(
                "app.services.ai_provider.asyncio.sleep", new=sleep_mock
            ):
                resp = client.post(
                    "/api/vision/upload",
                    files={"file": ("desk.png", png_bytes, "image/png")},
                    data={"mode": "seeing_assistant", "language": "en"},
                )
        assert resp.status_code == 200
        data = resp.json()
        assert data["response_source"] == "ai"
        assert data["ai_available"] is True
        assert "clear desk" in data["spoken_summary"].lower()
        assert attempts == 2
        sleep_mock.assert_awaited_once_with(0.5)
        assert "status=503" in caplog.text
        assert "provider=gemini" in caplog.text
        assert "test-secret-key-do-not-log" not in caplog.text
        assert base64.b64encode(png_bytes).decode("ascii") not in caplog.text
    finally:
        app.dependency_overrides.clear()


def test_gemini_vision_retry_exhaustion_on_503_and_non_retryable_errors():
    png_bytes = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR"
    fake_settings = Settings(gemini_api_key="test-fake-key", gemini_model="gemini-3.5-flash-lite")
    app.dependency_overrides[vision_router.get_settings] = lambda: fake_settings

    class _ErrorResp:
        def __init__(self, code, msg):
            self.status_code = code
            self._msg = msg

        def json(self):
            return {"error": {"message": self._msg}}

    try:
        # 1. Transient 503 exhausted after initial attempt + 2 retries (3 total attempts)
        mock_503 = AsyncMock(return_value=_ErrorResp(503, "Service unavailable"))
        sleep_mock = AsyncMock()
        with patch("app.services.ai_provider.httpx.AsyncClient.post", new=mock_503), patch(
            "app.services.ai_provider.asyncio.sleep", new=sleep_mock
        ):
            r503 = client.post(
                "/api/vision/upload",
                files={"file": ("scene.png", png_bytes, "image/png")},
                data={"mode": "seeing_assistant", "language": "en"},
            )
        assert r503.status_code == 200
        d503 = r503.json()
        assert d503["ai_available"] is False
        assert "temporarily unavailable" in (d503["disclaimer"] or "").lower()
        assert "try again" in (d503["disclaimer"] or "").lower()
        assert mock_503.await_count == 3
        assert [c.args[0] for c in sleep_mock.await_args_list] == [0.5, 1.0]

        # 2. Non-retryable errors must NOT retry (1 attempt each)
        for status_code, msg in (
            (403, "API key not valid"),
            (400, "Invalid argument"),
            (404, "Model not found"),
            (429, "Quota exceeded"),
        ):
            mock_err = AsyncMock(return_value=_ErrorResp(status_code, msg))
            sleep_non_retry = AsyncMock()
            with patch("app.services.ai_provider.httpx.AsyncClient.post", new=mock_err), patch(
                "app.services.ai_provider.asyncio.sleep", new=sleep_non_retry
            ):
                r = client.post(
                    "/api/vision/upload",
                    files={"file": ("scene.png", png_bytes, "image/png")},
                    data={"mode": "seeing_assistant", "language": "en"},
                )
            assert r.status_code == 200
            assert mock_err.await_count == 1
            assert sleep_non_retry.await_count == 0
    finally:
        app.dependency_overrides.clear()


def test_sarvam_tts_missing_key_reports_honestly():
    no_key_settings = Settings(sarvam_api_key="")
    app.dependency_overrides[assistant_router.get_settings] = lambda: no_key_settings
    try:
        resp = client.post(
            "/api/assistant/tts",
            json={"text": "There is a chair ahead of you.", "language": "en", "pace": 1.0},
        )
        assert resp.status_code == 503
        data = resp.json()
        assert "not configured" in data["error"]["message"].lower()
    finally:
        app.dependency_overrides.clear()


def test_sarvam_tts_success_and_error_handling():
    captured_requests = []

    class _AudioResp:
        def __init__(self, code, content=b"ID3fake-mp3-bytes"):
            self.status_code = code
            self.content = content

    async def fake_post(self, url, headers=None, json=None):
        captured_requests.append({"url": url, "headers": headers or {}, "json": json or {}})
        return _AudioResp(200, b"ID3-sarvam-mp3")

    fake_settings = Settings(sarvam_api_key="test-sarvam-secret-never-expose")
    app.dependency_overrides[assistant_router.get_settings] = lambda: fake_settings
    try:
        with patch("app.services.ai_provider.httpx.AsyncClient.post", new=fake_post):
            en_resp = client.post(
                "/api/assistant/tts",
                json={"text": "Keys are on the table.", "language": "en", "pace": 1.0},
            )
            assert en_resp.status_code == 200
            assert en_resp.headers["content-type"].startswith("audio/mpeg")
            assert en_resp.content == b"ID3-sarvam-mp3"

            hi_resp = client.post(
                "/api/assistant/tts",
                json={"text": "चाबी मेज़ पर है।", "language": "hi", "pace": 0.95},
            )
            assert hi_resp.status_code == 200
            assert hi_resp.content == b"ID3-sarvam-mp3"

        assert captured_requests[0]["url"] == "https://api.sarvam.ai/text-to-speech/stream"
        assert captured_requests[0]["headers"]["api-subscription-key"] == "test-sarvam-secret-never-expose"
        assert captured_requests[0]["json"]["model"] == "bulbul:v4-flash"
        assert captured_requests[0]["json"]["language_code"] == "en-IN"
        assert captured_requests[0]["json"]["speaker"] == "aparna_en_companion"
        assert captured_requests[0]["json"]["output_audio_codec"] == "mp3"
        assert captured_requests[1]["json"]["language_code"] == "hi-IN"
        assert captured_requests[1]["json"]["speaker"] == "ritu_hi_conversation"

        # Error handling: 403 invalid key, 429 rate limit, timeout, whitespace text
        with patch(
            "app.services.ai_provider.httpx.AsyncClient.post",
            new=AsyncMock(return_value=_AudioResp(403, b"")),
        ):
            r403 = client.post("/api/assistant/tts", json={"text": "Hello", "language": "en"})
            assert r403.status_code == 502
            assert "test-sarvam-secret-never-expose" not in r403.text

        with patch(
            "app.services.ai_provider.httpx.AsyncClient.post",
            new=AsyncMock(return_value=_AudioResp(429, b"")),
        ):
            r429 = client.post("/api/assistant/tts", json={"text": "Hello", "language": "en"})
            assert r429.status_code == 429

        with patch(
            "app.services.ai_provider.httpx.AsyncClient.post",
            new=AsyncMock(side_effect=httpx.TimeoutException("Timed out")),
        ):
            rtimeout = client.post("/api/assistant/tts", json={"text": "Hello", "language": "en"})
            assert rtimeout.status_code == 504

        rblank = client.post("/api/assistant/tts", json={"text": "   ", "language": "en"})
        assert rblank.status_code == 400
    finally:
        app.dependency_overrides.clear()


def test_document_reader_ocr_paragraphs_long_text_and_cached_followup():
    long_doc = "\n\n".join(
        [
            "ELECTRICITY BILL NOTICE",
            "Due Date: 25-05-2026\nTotal Amount: Rs. 1,450",
            "Paragraph 1: " + ("Please pay before the due date to avoid late fees. " * 12),
            "Paragraph 2: " + ("For billing support call the helpline shown on page one. " * 12),
        ]
    )
    fake_ocr = {
        "ocr_available": True,
        "extracted_text": long_doc,
        "paragraphs": [p.strip() for p in long_doc.split("\n\n")],
        "ocr_confidence": 88.5,
        "document_quality": "good",
        "error": None,
        "warning": None,
    }
    png_bytes = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR"
    fake_settings = Settings(gemini_api_key="test-fake-key", gemini_model="gemini-3.5-flash-lite")
    app.dependency_overrides[vision_router.get_settings] = lambda: fake_settings
    app.dependency_overrides[assistant_router.get_settings] = lambda: fake_settings

    try:
        with patch("app.services.assistant_service.extract_text_from_image", return_value=fake_ocr), patch(
            "app.services.assistant_service.generate_ai_vision_result", new=AsyncMock()
        ) as vision_mock, patch(
            "app.services.assistant_service.generate_ai_text_result",
            new=AsyncMock(return_value=type("R", (), {"text": "The due date is 25-05-2026 and total is Rs. 1,450.", "error_code": None, "error_message": None})()),
        ) as text_mock:
            upload_resp = client.post(
                "/api/vision/upload",
                files={"file": ("bill.png", png_bytes, "image/png")},
                data={"mode": "document_reader", "language": "en", "question": "Read this document"},
            )
            assert upload_resp.status_code == 200
            data = upload_resp.json()
            assert data["document_quality"] == "good"
            assert data["ocr_confidence"] == 88.5
            assert len(data["paragraphs"]) == 4
            assert "Paragraph 2:" in data["spoken_summary"]
            # Must NOT send document image to Gemini Vision when OCR succeeded
            assert vision_mock.await_count == 0

            # Follow-up question reuses OCR text without re-sending image to Gemini Vision
            followup_resp = client.post(
                "/api/assistant/query",
                json={
                    "prompt": "Summarize this document",
                    "mode": "document_reader",
                    "language": "en",
                    "context": {"image_id": data["image_id"]},
                },
            )
            assert followup_resp.status_code == 200
            assert "25-05-2026" in followup_resp.json()["spoken_response"]
            assert vision_mock.await_count == 0
            assert text_mock.await_count == 1
    finally:
        app.dependency_overrides.clear()


def test_document_reader_empty_and_blurry_reports_honestly():
    png_bytes = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR"
    for quality, text in (("empty", ""), ("low", "a b 1")):
        fake_ocr = {
            "ocr_available": True,
            "extracted_text": text,
            "paragraphs": [text] if text else [],
            "ocr_confidence": 18.0 if text else None,
            "document_quality": quality,
            "error": None,
            "warning": None,
        }
        with patch("app.services.assistant_service.extract_text_from_image", return_value=fake_ocr):
            for lang, expected_phrase in (("en", "hold the page steady"), ("hi", "अच्छी रोशनी")):
                resp = client.post(
                    "/api/vision/upload",
                    files={"file": ("blurry.png", png_bytes, "image/png")},
                    data={"mode": "document_reader", "language": lang, "question": "Read this"},
                )
                assert resp.status_code == 200
                body = resp.json()
                assert body["document_quality"] == quality
                assert expected_phrase in body["spoken_summary"].lower()


def test_safety_analyze_image_screenshot_and_three_risk_levels():
    png_bytes = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR"
    with patch(
        "app.routers.safety.extract_text_from_image",
        return_value={"ocr_available": True, "extracted_text": "URGENT: Share OTP now at http://bit.ly/fake"},
    ):
        resp = client.post(
            "/api/safety/analyze-image",
            files={"file": ("sms.png", png_bytes, "image/png")},
            data={"language": "en"},
        )
        assert resp.status_code == 200
        assert resp.json()["risk_level"] == "HIGH RISK"

    with patch(
        "app.routers.safety.extract_text_from_image",
        return_value={"ocr_available": True, "extracted_text": ""},
    ):
        empty_resp = client.post(
            "/api/safety/analyze-image",
            files={"file": ("blank.png", png_bytes, "image/png")},
            data={"language": "en"},
        )
        assert empty_resp.status_code == 422

    # Verify SUSPICIOUS and NO OBVIOUS INDICATORS categories
    susp = client.post("/api/safety/analyze", json={"message": "Please share your OTP.", "language": "en"})
    assert susp.status_code == 200
    assert susp.json()["risk_level"] == "SUSPICIOUS"

    clean = client.post("/api/safety/analyze", json={"message": "Hi, meeting at 4 PM today.", "language": "en"})
    assert clean.status_code == 200
    assert clean.json()["risk_level"] == "NO OBVIOUS INDICATORS"


def test_document_reader_docx_upload():
    import io
    import zipfile

    buf = io.BytesIO()
    xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
        "<w:body>"
        "<w:p><w:r><w:t>NOTICE OF APPOINTMENT</w:t></w:r></w:p>"
        "<w:p><w:r><w:t>Date: 18-06-2026. Fee: Rs. 500.</w:t></w:r></w:p>"
        "</w:body></w:document>"
    )
    with zipfile.ZipFile(buf, "w") as zf:
        zf.writestr("word/document.xml", xml)

    resp = client.post(
        "/api/vision/upload",
        files={
            "file": (
                "notice.docx",
                buf.getvalue(),
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            )
        },
        data={"mode": "document_reader", "language": "en"},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["document_quality"] == "good"
    assert len(data["paragraphs"]) == 2
    assert "NOTICE OF APPOINTMENT" in data["spoken_summary"]
    assert "18-06-2026" in data["extracted_fields"]["dates"]
