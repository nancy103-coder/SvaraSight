from collections import OrderedDict
from datetime import datetime, timezone
import time
import uuid
from typing import Any, Dict, List, Optional, Tuple

from app.config import Settings
from app.schemas import (
    AssistantMode,
    AssistantRequest,
    AssistantResponse,
    CapabilityItem,
    LanguageCode,
    VisionUploadResponse,
)
from app.services.ai_provider import (
    AIResult,
    generate_ai_text_result,
    generate_ai_vision_result,
)
from app.services.ocr_service import (
    extract_structured_fields,
    extract_text_from_docx,
    extract_text_from_image,
    extract_text_from_pdf,
)

_IMAGE_CACHE_MAX_ITEMS = 40
_IMAGE_CACHE_TTL_SECONDS = 1800
_IMAGE_CACHE: "OrderedDict[str, Dict[str, Any]]" = OrderedDict()


def _prune_image_cache() -> None:
    now = time.monotonic()
    expired = [
        key
        for key, item in _IMAGE_CACHE.items()
        if now - item["created_at"] > _IMAGE_CACHE_TTL_SECONDS
    ]
    for key in expired:
        _IMAGE_CACHE.pop(key, None)
    while len(_IMAGE_CACHE) > _IMAGE_CACHE_MAX_ITEMS:
        _IMAGE_CACHE.popitem(last=False)


def _cache_uploaded_image(
    *,
    raw_bytes: bytes,
    content_type: str,
    filename: str,
    extracted_text: str,
) -> str:
    _prune_image_cache()
    image_id = str(uuid.uuid4())
    _IMAGE_CACHE[image_id] = {
        "raw_bytes": raw_bytes,
        "content_type": content_type,
        "filename": filename,
        "extracted_text": extracted_text,
        "created_at": time.monotonic(),
    }
    return image_id


def _get_cached_image(image_id: Optional[str]) -> Optional[Dict[str, Any]]:
    if not image_id:
        return None
    _prune_image_cache()
    item = _IMAGE_CACHE.get(image_id)
    if item is not None:
        _IMAGE_CACHE.move_to_end(image_id)
    return item

MODE_CAPABILITIES: List[CapabilityItem] = [
    CapabilityItem(
        id=AssistantMode.SEEING_ASSISTANT,
        title="Seeing Assistant",
        description="Scene narration and visual question answering when AI vision is configured.",
        supports_vision=True,
    ),
    CapabilityItem(
        id=AssistantMode.DOCUMENT_READER,
        title="Document Reader",
        description="Extracts printed text, dates, and totals via OCR and reads them aloud.",
        supports_vision=True,
    ),
    CapabilityItem(
        id=AssistantMode.SMART_SHOPPING,
        title="Smart Shopping",
        description="Reads product labels via OCR and checks currency/products with AI vision when configured.",
        supports_vision=True,
    ),
    CapabilityItem(
        id=AssistantMode.PUBLIC_TRANSPORT,
        title="Public Transport",
        description="Reads visible bus boards and route numbers from uploaded images without fabricating routes.",
        supports_vision=True,
    ),
    CapabilityItem(
        id=AssistantMode.VOICE_FORMS,
        title="Voice Forms",
        description="Guides and fills a sample form one field at a time by voice with explicit confirmation.",
        supports_vision=False,
    ),
    CapabilityItem(
        id=AssistantMode.DIGITAL_SAFETY,
        title="Digital Safety",
        description="Highlights suspicious scam indicators in messages and links without claiming full verification.",
        supports_vision=True,
    ),
    CapabilityItem(
        id=AssistantMode.PERSONAL_MEMORY,
        title="Personal Memory",
        description="Saves, recalls, updates, and deletes personal item locations locally in your browser.",
        supports_vision=False,
    ),
]

SUPPORTED_LANGUAGES: List[Dict[str, str]] = [
    {"code": LanguageCode.EN.value, "name": "English", "native_name": "English", "locale": "en-IN"},
    {"code": LanguageCode.HI.value, "name": "Hindi", "native_name": "हिन्दी", "locale": "hi-IN"},
    {"code": LanguageCode.KN.value, "name": "Kannada", "native_name": "ಕನ್ನಡ", "locale": "kn-IN"},
]

_MODE_HEADLINES: Dict[AssistantMode, Dict[LanguageCode, str]] = {
    AssistantMode.SEEING_ASSISTANT: {
        LanguageCode.EN: "Seeing Assistant",
        LanguageCode.HI: "सीइंग असिस्टेंट",
        LanguageCode.KN: "ಸೀಯಿಂಗ್ ಅಸಿಸ್ಟೆಂಟ್",
    },
    AssistantMode.DOCUMENT_READER: {
        LanguageCode.EN: "Document Reader",
        LanguageCode.HI: "डॉक्यूमेंट रीडर",
        LanguageCode.KN: "ಡಾಕ್ಯುಮೆಂಟ್ ರೀಡರ್",
    },
    AssistantMode.SMART_SHOPPING: {
        LanguageCode.EN: "Smart Shopping & Currency",
        LanguageCode.HI: "स्मार्ट शॉपिंग और मुद्रा",
        LanguageCode.KN: "ಸ್ಮಾರ್ಟ್ ಶಾಪಿಂಗ್ ಮತ್ತು ಕರೆನ್ಸಿ",
    },
    AssistantMode.PUBLIC_TRANSPORT: {
        LanguageCode.EN: "Public Transport",
        LanguageCode.HI: "सार्वजनिक परिवहन",
        LanguageCode.KN: "ಸಾರ್ವಜನಿಕ ಸಾರಿಗೆ",
    },
    AssistantMode.VOICE_FORMS: {
        LanguageCode.EN: "Voice Forms Assistant",
        LanguageCode.HI: "वॉइस फॉर्म सहायक",
        LanguageCode.KN: "ಧ್ವನಿ ಫಾರ್ಮ್ ಸಹಾಯಕ",
    },
    AssistantMode.DIGITAL_SAFETY: {
        LanguageCode.EN: "Digital Safety",
        LanguageCode.HI: "डिजिटल सुरक्षा",
        LanguageCode.KN: "ಡಿಜಿಟಲ್ ಸುರಕ್ಷತೆ",
    },
    AssistantMode.PERSONAL_MEMORY: {
        LanguageCode.EN: "Personal Memory",
        LanguageCode.HI: "पर्सनल मेमोरी",
        LanguageCode.KN: "ವೈಯಕ್ತಿಕ ಸ್ಮರಣೆ",
    },
}

_FALLBACK_DISCLAIMERS: Dict[LanguageCode, str] = {
    LanguageCode.EN: "No external AI API key is configured. Showing local assistant guidance only.",
    LanguageCode.HI: "कोई बाहरी AI API कुंजी कॉन्फ़िगर नहीं है। केवल स्थानीय सहायता दिखाई जा रही है।",
    LanguageCode.KN: "ಬಾಹ್ಯ AI API ಕೀ ಕಾನ್ಫಿಗರ್ ಆಗಿಲ್ಲ. ಸ್ಥಳೀಯ ಸಹಾಯವನ್ನು ಮಾತ್ರ ತೋರಿಸಲಾಗುತ್ತಿದೆ.",
}


def _utc_timestamp() -> str:
    return datetime.now(timezone.utc).isoformat()


def _provider_mode(settings: Settings) -> str:
    return "configured" if settings.has_any_ai_key else "local-fallback"


def _local_query_fallback(payload: AssistantRequest) -> Tuple[str, List[str]]:
    prompt_clean = payload.prompt.strip()
    extracted_text = ""
    if payload.context and isinstance(payload.context.get("extracted_text"), str):
        extracted_text = payload.context["extracted_text"].strip()

    if extracted_text:
        snippet = extracted_text[:450]
        if payload.language == LanguageCode.HI:
            return (
                f"आपके हाल के दस्तावेज़ से निकाला गया टेक्स्ट: {snippet}। "
                "गहन प्रश्न-उत्तर के लिए AI API कुंजी जोड़ें।",
                ["पूरा टेक्स्ट दोबारा सुनने के लिए 'Repeat that' कहें।"],
            )
        if payload.language == LanguageCode.KN:
            return (
                f"ಇತ್ತೀಚಿನ ಚಿತ್ರದಿಂದ ತೆಗೆದ ಪಠ್ಯ: {snippet}. "
                "ವಿವರವಾದ ಪ್ರಶ್ನೋತ್ತರಕ್ಕಾಗಿ AI API ಕೀ ಸೇರಿಸಿ.",
                ["ಮತ್ತೆ ಕೇಳಲು 'Repeat that' ಎಂದು ಹೇಳಿ."],
            )
        return (
            f"From the extracted OCR text: {snippet}. "
            "No AI API key is configured for deeper reasoning, so I am reading the extracted text directly.",
            ["Say 'Repeat that' to hear this again.", "Upload another image or configure an AI key for Q&A."],
        )

    if payload.language == LanguageCode.HI:
        return (
            f"स्थानीय मोड सक्रिय है। आपका संदेश मिला: \"{prompt_clean}\"। "
            "कस्टमाइज़्ड AI उत्तरों के लिए बैकएंड में Gemini या OpenAI API कुंजी जोड़ें।",
            ["दस्तावेज़ पढ़ने के लिए फ़ोटो अपलोड करें", "वॉइस कमांड के लिए 'Help' कहें"],
        )
    if payload.language == LanguageCode.KN:
        return (
            f"ಸ್ಥಳೀಯ ಮೋಡ್ ಸಕ್ರಿಯವಾಗಿದೆ. ನಿಮ್ಮ ವಿನಂತಿ ಸ್ವೀಕರಿಸಲಾಗಿದೆ: \"{prompt_clean}\". "
            "AI ಉತ್ತರಗಳಿಗಾಗಿ ಬ್ಯಾಕೆಂಡ್‌ನಲ್ಲಿ Gemini ಅಥವಾ OpenAI API ಕೀ ಸೇರಿಸಿ.",
            ["ದಾಖಲೆ ಓದಲು ಚಿತ್ರವನ್ನು ಅಪ್‌ಲೋಡ್ ಮಾಡಿ", "ಧ್ವನಿ ಆಜ್ಞೆಗಳಿಗಾಗಿ 'Help' ಎಂದು ಹೇಳಿ"],
        )

    return (
        f"Local fallback mode is active (no AI API key configured). I received: \"{prompt_clean}\". "
        "You can still use local voice commands, OCR document reading, digital safety checks, voice forms, and personal memory.",
        [
            "Say 'Help' to hear all offline voice commands",
            "Upload or capture an image for local OCR text extraction",
            "Configure GEMINI_API_KEY or OPENAI_API_KEY for full AI conversation",
        ],
    )


async def process_assistant_query(payload: AssistantRequest, settings: Settings) -> AssistantResponse:
    """Process a voice/text assistant request with real AI (including cached image follow-ups) or honest fallback."""
    headline = _MODE_HEADLINES[payload.mode][payload.language]
    prompt_clean = payload.prompt.strip()

    image_id = (
        str(payload.context.get("image_id")).strip()
        if payload.context and payload.context.get("image_id")
        else None
    )
    cached_image = _get_cached_image(image_id)

    if cached_image is not None:
        cached_ocr = cached_image.get("extracted_text", "")
        if payload.mode == AssistantMode.DOCUMENT_READER and cached_ocr.strip():
            # Reuse extracted OCR text instead of re-sending the document image to Gemini Vision.
            merged_context = dict(payload.context or {})
            merged_context["extracted_text"] = cached_ocr
            ai_result = await generate_ai_text_result(
                prompt=prompt_clean,
                mode=payload.mode,
                language=payload.language,
                settings=settings,
                context=merged_context,
            )
        else:
            history = (
                payload.context.get("history")
                if payload.context and isinstance(payload.context.get("history"), list)
                else None
            )
            ai_result: AIResult = await generate_ai_vision_result(
                raw_bytes=cached_image["raw_bytes"],
                content_type=cached_image["content_type"],
                mode=payload.mode,
                language=payload.language,
                question=prompt_clean,
                ocr_text=cached_ocr,
                settings=settings,
                history=history,
            )
    else:
        ai_result = await generate_ai_text_result(
            prompt=prompt_clean,
            mode=payload.mode,
            language=payload.language,
            settings=settings,
            context=payload.context,
        )

    if ai_result.text:
        ai_hints = {
            LanguageCode.EN: ["Ask a follow-up question or say 'Repeat that'."],
            LanguageCode.HI: ["अनुवर्ती प्रश्न पूछें या 'दोहराओ' कहें।"],
            LanguageCode.KN: ["ಮುಂದಿನ ಪ್ರಶ್ನೆ ಕೇಳಿ ಅಥವಾ 'ಮತ್ತೆ ಹೇಳು' ಎಂದು ಹೇಳಿ."],
        }
        return AssistantResponse(
            request_id=str(uuid.uuid4()),
            mode=payload.mode,
            language=payload.language,
            spoken_response=ai_result.text,
            headline=headline,
            action_hints=ai_hints.get(payload.language, ai_hints[LanguageCode.EN]),
            provider_mode=_provider_mode(settings),
            response_source="ai",
            ai_available=True,
            disclaimer=None,
            timestamp=_utc_timestamp(),
        )

    spoken_response, hints = _local_query_fallback(payload)
    disclaimer = _FALLBACK_DISCLAIMERS[payload.language]
    response_source = "local-fallback"

    if ai_result.error_code and ai_result.error_code != "missing_key" and ai_result.error_message:
        disclaimer = ai_result.error_message
        response_source = "unavailable"
        if not (payload.context and payload.context.get("extracted_text")):
            spoken_response = ai_result.error_message

    return AssistantResponse(
        request_id=str(uuid.uuid4()),
        mode=payload.mode,
        language=payload.language,
        spoken_response=spoken_response,
        headline=headline,
        action_hints=hints,
        provider_mode=_provider_mode(settings),
        response_source=response_source,
        ai_available=False,
        disclaimer=disclaimer,
        timestamp=_utc_timestamp(),
    )


def _mode_safety_notes(mode: AssistantMode) -> List[str]:
    if mode == AssistantMode.DOCUMENT_READER:
        return [
            "Medication-related information must be verified against the actual packaging or a qualified healthcare professional.",
        ]
    if mode == AssistantMode.SMART_SHOPPING:
        return [
            "Currency recognition requires a configured AI vision model and clear framing; verify denominations carefully.",
        ]
    if mode == AssistantMode.PUBLIC_TRANSPORT:
        return [
            "Live bus schedules and route arrivals are not connected; verify board numbers carefully before boarding.",
        ]
    return []


async def process_vision_upload(
    *,
    raw_bytes: bytes,
    filename: str,
    content_type: str,
    size_bytes: int,
    mode: AssistantMode,
    language: LanguageCode,
    question: str,
    settings: Settings,
) -> VisionUploadResponse:
    """Run real local OCR / document extraction and optional AI vision; never fabricate contents."""
    is_pdf = content_type == "application/pdf" or filename.lower().endswith(".pdf")
    is_docx = (
        content_type == "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        or filename.lower().endswith(".docx")
    )
    if is_pdf:
        ocr_result = extract_text_from_pdf(raw_bytes)
    elif is_docx:
        ocr_result = extract_text_from_docx(raw_bytes)
    else:
        ocr_result = extract_text_from_image(raw_bytes, language)

    ocr_available = bool(ocr_result["ocr_available"])
    extracted_text = str(ocr_result.get("extracted_text") or "")
    paragraphs: List[str] = list(ocr_result.get("paragraphs") or [])
    ocr_confidence = ocr_result.get("ocr_confidence")
    document_quality = str(ocr_result.get("document_quality") or "unknown")
    extracted_fields = extract_structured_fields(extracted_text)

    image_id = (
        None
        if (is_pdf or is_docx)
        else _cache_uploaded_image(
            raw_bytes=raw_bytes,
            content_type=content_type,
            filename=filename,
            extracted_text=extracted_text,
        )
    )

    alnum_count = sum(1 for ch in extracted_text if ch.isalnum())
    is_doc_mode = mode == AssistantMode.DOCUMENT_READER or is_pdf or is_docx

    # In Document Reader mode (or PDF/DOCX), reuse local extraction directly when available
    # and report poor framing/blurriness honestly without guessing text.
    if is_doc_mode and (ocr_available or is_pdf or is_docx):
        ai_vision_result = AIResult(text=None, error_code=None)
    else:
        ai_vision_result = await generate_ai_vision_result(
            raw_bytes=raw_bytes,
            content_type=content_type,
            mode=mode,
            language=language,
            question=question,
            ocr_text=extracted_text,
            settings=settings,
        )
    ai_vision_text = ai_vision_result.text

    safety_alerts = _mode_safety_notes(mode)
    detected_elements: List[str] = []
    disclaimer: Optional[str] = None

    if ai_vision_result.error_code and ai_vision_result.error_code != "missing_key" and ai_vision_result.error_message:
        safety_alerts.append(ai_vision_result.error_message)

    if is_doc_mode and ocr_available and (document_quality == "empty" or (document_quality == "low" and alnum_count < 12)):
        ai_available = False
        response_source = "local-ocr" if extracted_text else "unavailable"
        if language == LanguageCode.HI:
            spoken_summary = (
                "मुझे यहाँ कोई स्पष्ट दस्तावेज़ नहीं दिख रहा है। कृपया पेज को अच्छी रोशनी में स्थिर रखें, थोड़ा पीछे हटाएं ताकि किनारे दिखें, और फिर से कोशिश करें।"
            )
            disclaimer = "टेक्स्ट स्पष्ट नहीं था; कोई अनुमान नहीं लगाया गया।"
        else:
            spoken_summary = (
                "I cannot read a clear document here. Please hold the page steady in good light, move slightly back so all edges are visible, and try again."
            )
            disclaimer = "Text was unclear or missing; nothing was guessed."
    elif ai_vision_text:
        spoken_summary = ai_vision_text
        response_source = "ai"
        ai_available = True
        if extracted_text:
            detected_elements.append(f"OCR extracted {len(extracted_text.splitlines())} line(s) of text.")
    elif extracted_text:
        response_source = "local-ocr"
        ai_available = False
        if is_doc_mode:
            if language == LanguageCode.HI:
                spoken_summary = f"दस्तावेज़ मिल गया। पढ़ रहा हूँ: {extracted_text}"
                disclaimer = "स्थानीय Tesseract OCR से पढ़ा गया। स्पष्ट न होने पर कृपया फिर से कैप्चर करें।"
            else:
                spoken_summary = f"Document ready. {extracted_text}"
                disclaimer = "Read using local Tesseract OCR. Re-capture if any word sounds unclear."
        else:
            preview = extracted_text[:600]
            if language == LanguageCode.HI:
                spoken_summary = f"{filename} से निकाला गया टेक्स्ट: {preview}"
                disclaimer = (
                    "यह परिणाम केवल स्थानीय OCR से है (AI विज़न कुंजी कॉन्फ़िगर नहीं है)। "
                    "OCR अक्षर या अंक गलत पढ़ सकता है; बिना AI विज़न के वस्तुओं या नोटों की पहचान नहीं हो सकती।"
                )
            elif language == LanguageCode.KN:
                spoken_summary = f"{filename} ನಿಂದ ತೆಗೆದ ಪಠ್ಯ: {preview}"
                disclaimer = (
                    "ಈ ಫಲಿತಾಂಶವು ಸ್ಥಳೀಯ OCR ನಿಂದ ಮಾತ್ರ (AI ವಿಷನ್ ಕೀ ಇಲ್ಲ). "
                    "OCR ಅಕ್ಷರಗಳು ಅಥವಾ ಅಂಕಿಗಳನ್ನು ತಪ್ಪಾಗಿ ಓದಬಹುದು; ವಸ್ತುಗಳು ಅಥವಾ ಕರೆನ್ಸಿಯನ್ನು ಗುರುತಿಸಲು ಸಾಧ್ಯವಿಲ್ಲ."
                )
            else:
                spoken_summary = f"Extracted text from {filename}: {preview}"
                disclaimer = (
                    "Result generated from local OCR only (no AI vision key configured). "
                    "OCR can misread digits or blurry text, and non-text objects or currency notes cannot be identified without AI vision."
                )

        if extracted_fields.get("dates"):
            detected_elements.append(f"Dates found: {', '.join(extracted_fields['dates'])}")
        if extracted_fields.get("amounts"):
            detected_elements.append(f"Amounts/Prices found: {', '.join(extracted_fields['amounts'])}")
        if extracted_fields.get("key_lines"):
            detected_elements.append(f"Key lines: {' | '.join(extracted_fields['key_lines'][:3])}")
        if extracted_fields.get("number_tokens") and mode == AssistantMode.PUBLIC_TRANSPORT:
            detected_elements.append(f"Possible board/route numbers: {', '.join(extracted_fields['number_tokens'])}")
        if not detected_elements:
            detected_elements.append(f"OCR extracted {len(extracted_text.splitlines())} line(s) of text.")
        alnum_count = sum(1 for ch in extracted_text if ch.isalnum())
        if alnum_count < 12:
            safety_alerts.append(
                "OCR detected very little readable text; lighting, focus, or angle may be unclear."
            )
    else:
        ai_available = False
        response_source = "unavailable"
        if not settings.has_any_ai_key and not ocr_available:
            if language == LanguageCode.KN:
                spoken_summary = (
                    f"'{filename}' ಚಿತ್ರವನ್ನು ಸ್ವೀಕರಿಸಲಾಗಿದೆ, ಆದರೆ AI ವಿಷನ್ ಕೀ ಅಥವಾ ಸ್ಥಳೀಯ OCR ಎಂಜಿನ್ "
                    "ಲಭ್ಯವಿಲ್ಲದ ಕಾರಣ ಚಿತ್ರ ವಿಶ್ಲೇಷಣೆ ಈಗ ಲಭ್ಯವಿಲ್ಲ."
                )
                disclaimer = "GEMINI_API_KEY ಅಥವಾ OPENAI_API_KEY ಕಾನ್ಫಿಗರ್ ಮಾಡಿ, ಅಥವಾ Tesseract OCR ಇರುವ Docker ಬಳಸಿ."
            elif language == LanguageCode.HI:
                spoken_summary = (
                    f"छवि '{filename}' प्राप्त हुई, लेकिन AI विज़न कुंजी या स्थानीय OCR इंजन उपलब्ध न होने के कारण "
                    "अभी छवि विश्लेषण उपलब्ध नहीं है।"
                )
                disclaimer = "GEMINI_API_KEY या OPENAI_API_KEY कॉन्फ़िगर करें, या Tesseract OCR के साथ Docker चलाएं।"
            else:
                spoken_summary = (
                    f"Image '{filename}' was received, but image analysis is currently unavailable because neither "
                    "an AI vision API key nor the local OCR engine is available in this runtime."
                )
                disclaimer = "Configure GEMINI_API_KEY or OPENAI_API_KEY, or run in Docker with Tesseract OCR enabled."
        elif not settings.has_any_ai_key:
            if language == LanguageCode.KN:
                spoken_summary = (
                    f"'{filename}' ಚಿತ್ರದಲ್ಲಿ ಸ್ಥಳೀಯ OCR ಗೆ ಓದಬಹುದಾದ ಮುದ್ರಿತ ಪಠ್ಯ ಕಂಡುಬಂದಿಲ್ಲ, ಮತ್ತು ದೃಶ್ಯಗಳು "
                    "ಅಥವಾ ವಸ್ತುಗಳನ್ನು ವಿವರಿಸಲು AI ವಿಷನ್ ಕೀ ಕಾನ್ಫಿಗರ್ ಆಗಿಲ್ಲ."
                )
                disclaimer = "ಚಿತ್ರ ವಿವರಣೆ ಮತ್ತು ಕರೆನ್ಸಿ ಗುರುತಿಸುವಿಕೆಗೆ AI ವಿಷನ್ ಕೀ ಅಗತ್ಯವಿದೆ."
            elif language == LanguageCode.HI:
                spoken_summary = (
                    f"स्थानीय OCR को '{filename}' में कोई पठनीय मुद्रित पाठ नहीं मिला, और दृश्य या वस्तुओं का "
                    "वर्णन करने के लिए कोई AI विज़न कुंजी कॉन्फ़िगर नहीं है।"
                )
                disclaimer = "छवि विवरण और मुद्रा पहचान के लिए कॉन्फ़िगर की गई AI विज़न कुंजी आवश्यक है।"
            else:
                spoken_summary = (
                    f"Local OCR found no readable printed text in '{filename}', and no AI vision API key is configured "
                    "to describe scenes, objects, or currency."
                )
                disclaimer = "Image description and currency identification require a configured AI vision key."
        else:
            if ai_vision_result.error_message and ai_vision_result.error_code != "missing_key":
                spoken_summary = f"Image '{filename}' was received, but AI vision failed: {ai_vision_result.error_message}"
                disclaimer = ai_vision_result.error_message
            elif language == LanguageCode.KN:
                spoken_summary = f"'{filename}' ಚಿತ್ರವನ್ನು ಈಗ ವಿಶ್ಲೇಷಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ ಮತ್ತು ಓದಬಹುದಾದ ಪಠ್ಯ ಕಂಡುಬಂದಿಲ್ಲ."
                disclaimer = "ಚಿತ್ರ ಸ್ಪಷ್ಟವಾಗಿದೆಯೇ, ಬೆಳಕು ಸರಿಯಾಗಿದೆಯೇ ಮತ್ತು AI API ಕೀ ಮಾನ್ಯವಾಗಿದೆಯೇ ಪರಿಶೀಲಿಸಿ."
            elif language == LanguageCode.HI:
                spoken_summary = f"छवि '{filename}' का अभी विश्लेषण नहीं हो सका और कोई पठनीय पाठ नहीं मिला।"
                disclaimer = "जांचें कि छवि स्पष्ट है, रोशनी पर्याप्त है और आपकी AI API कुंजी मान्य है।"
            else:
                spoken_summary = (
                    f"Image '{filename}' could not be analyzed right now and no readable text was detected."
                )
                disclaimer = "Check that the image is clear, well-lit, and that your AI API key is valid."

    if ocr_result.get("warning"):
        safety_alerts.append(str(ocr_result["warning"]))
    if ocr_result.get("error"):
        safety_alerts.append(str(ocr_result["error"]))

    return VisionUploadResponse(
        request_id=str(uuid.uuid4()),
        image_id=image_id,
        mode=mode,
        language=language,
        filename=filename,
        content_type=content_type,
        size_bytes=size_bytes,
        spoken_summary=spoken_summary,
        detected_elements=detected_elements,
        safety_alerts=safety_alerts,
        extracted_text=extracted_text,
        extracted_fields=extracted_fields,
        paragraphs=paragraphs,
        ocr_confidence=ocr_confidence,
        document_quality=document_quality,
        ocr_available=ocr_available,
        ai_available=ai_available,
        response_source=response_source,
        disclaimer=disclaimer,
        provider_mode=_provider_mode(settings),
        timestamp=_utc_timestamp(),
    )
