from fastapi.testclient import TestClient

from app.main import app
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
        assert data["risk_level"] == "high"
        assert len(data["indicators"]) >= 3
        assert data["disclaimer"]
