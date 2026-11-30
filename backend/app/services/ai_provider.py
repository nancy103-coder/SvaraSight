import asyncio
import base64
from dataclasses import dataclass
import logging
from typing import Any, Dict, List, Optional
import httpx

from app.config import Settings
from app.schemas import AssistantMode, LanguageCode

logger = logging.getLogger(__name__)

_TRANSIENT_GEMINI_STATUS_CODES = {500, 502, 503, 504}
_GEMINI_MAX_RETRIES = 2
_GEMINI_BASE_BACKOFF_SECONDS = 0.5

_LANGUAGE_NAMES = {
    LanguageCode.EN: "English",
    LanguageCode.HI: "Hindi",
    LanguageCode.KN: "Kannada",
}
DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite"


@dataclass
class AIResult:
    """Structured outcome from an AI provider call without ever exposing secrets."""

    text: Optional[str] = None
    error_code: Optional[str] = None  # missing_key | invalid_key | rate_limited | network_error | api_error
    error_message: Optional[str] = None
    provider: Optional[str] = None


def _normalize_image_mime(content_type: Optional[str]) -> str:
    mime = (content_type or "image/jpeg").strip().lower()
    if mime == "image/jpg":
        return "image/jpeg"
    return mime


def _build_history_lines(context: Optional[Dict[str, Any]]) -> List[str]:
    history_lines: List[str] = []
    if context and isinstance(context.get("history"), list):
        for turn in context["history"][-6:]:
            role = turn.get("role", "user")
            text = str(turn.get("text", "")).strip()
            if text:
                history_lines.append(f"{role}: {text}")
    return history_lines


async def generate_ai_text_result(
    *,
    prompt: str,
    mode: AssistantMode,
    language: LanguageCode,
    settings: Settings,
    context: Optional[Dict[str, Any]] = None,
) -> AIResult:
    """Call configured Gemini, OpenAI, or Sarvam API and return structured result."""
    lang_name = _LANGUAGE_NAMES.get(language, "English")
    history_lines = _build_history_lines(context)

    ocr_snippet = ""
    if context and context.get("extracted_text"):
        ocr_snippet = f"\nExtracted OCR text from recent image:\n{str(context['extracted_text'])[:1500]}\n"

    fields_snippet = ""
    if context and isinstance(context.get("extracted_fields"), dict) and context["extracted_fields"]:
        fields_snippet = f"\nExtracted structured fields: {context['extracted_fields']}\n"

    system_instruction = (
        f"You are SVARASIGHT, a concise, accurate voice-first AI accessibility companion for visually impaired users. "
        f"Active mode: {mode.value}. Respond in {lang_name}. "
        "Be clear, structured, and easy to listen to via text-to-speech. "
        "Never fabricate facts, prices, expiry dates, medication dosages, or live bus routes."
    )
    user_content = (
        (f"Recent conversation:\n" + "\n".join(history_lines) + "\n\n" if history_lines else "")
        + ocr_snippet
        + fields_snippet
        + f"User request: {prompt}"
    )

    if settings.gemini_api_key.strip():
        return await _call_gemini(
            api_key=settings.gemini_api_key.strip(),
            model=settings.gemini_model.strip() or DEFAULT_GEMINI_MODEL,
            system_instruction=system_instruction,
            user_text=user_content,
        )

    if settings.openai_api_key.strip():
        return await _call_openai(
            api_key=settings.openai_api_key.strip(),
            system_instruction=system_instruction,
            user_text=user_content,
        )

    if settings.sarvam_api_key.strip():
        return await _call_sarvam(
            api_key=settings.sarvam_api_key.strip(),
            system_instruction=system_instruction,
            user_text=user_content,
        )

    return AIResult(
        text=None,
        error_code="missing_key",
        error_message="No external AI API key is configured.",
    )


async def generate_ai_text(
    *,
    prompt: str,
    mode: AssistantMode,
    language: LanguageCode,
    settings: Settings,
    context: Optional[Dict[str, Any]] = None,
) -> Optional[str]:
    """Backwards-compatible wrapper returning text or None."""
    result = await generate_ai_text_result(
        prompt=prompt,
        mode=mode,
        language=language,
        settings=settings,
        context=context,
    )
    return result.text


async def generate_ai_vision_result(
    *,
    raw_bytes: bytes,
    content_type: str,
    mode: AssistantMode,
    language: LanguageCode,
    question: str,
    ocr_text: str,
    settings: Settings,
    history: Optional[List[Dict[str, Any]]] = None,
) -> AIResult:
    """Call configured Gemini or OpenAI vision model with actual image bytes & MIME type."""
    if not (settings.gemini_api_key.strip() or settings.openai_api_key.strip()):
        return AIResult(
            text=None,
            error_code="missing_key",
            error_message="No AI vision API key is configured.",
        )

    lang_name = _LANGUAGE_NAMES.get(language, "English")
    normalized_mime = _normalize_image_mime(content_type)
    history_lines = _build_history_lines({"history": history} if history else None)

    system_instruction = (
        f"You are SVARASIGHT, a voice-first accessibility assistant for a visually impaired user. "
        f"Active mode: {mode.value}. Respond in {lang_name}. "
        "Provide clear, spoken-friendly visual understanding covering as relevant: "
        "(1) scene description and spatial layout, (2) object identification, "
        "(3) visible signs, boards, and labels, (4) product information (brand, item type, price, expiry) when clearly visible, "
        "and (5) direct answers to the user's visual question or follow-up question. "
        "Describe ONLY what is clearly visible in the image. If something is blurry, cut off, or uncertain, "
        "explicitly state the uncertainty. Never fabricate currency denominations, prices, expiry dates, medicine instructions, or live bus schedules."
    )
    prompt_text = (
        (f"Recent conversation about this image:\n" + "\n".join(history_lines) + "\n\n" if history_lines else "")
        + f"User question: {question or 'Describe the scene, key objects, visible signs or labels, and any product details clearly visible.'}\n"
        + (f"Local OCR text detected: {ocr_text[:1200]}" if ocr_text else "No OCR text was detected locally.")
    )

    if settings.gemini_api_key.strip():
        return await _call_gemini(
            api_key=settings.gemini_api_key.strip(),
            model=settings.gemini_model.strip() or DEFAULT_GEMINI_MODEL,
            system_instruction=system_instruction,
            user_text=prompt_text,
            image_bytes=raw_bytes,
            image_mime=normalized_mime,
        )

    if settings.openai_api_key.strip():
        return await _call_openai(
            api_key=settings.openai_api_key.strip(),
            system_instruction=system_instruction,
            user_text=prompt_text,
            image_bytes=raw_bytes,
            image_mime=normalized_mime,
        )

    return AIResult(
        text=None,
        error_code="missing_key",
        error_message="No AI vision API key is configured.",
    )


async def generate_ai_vision(
    *,
    raw_bytes: bytes,
    content_type: str,
    mode: AssistantMode,
    language: LanguageCode,
    question: str,
    ocr_text: str,
    settings: Settings,
) -> Optional[str]:
    """Backwards-compatible wrapper returning vision text or None."""
    result = await generate_ai_vision_result(
        raw_bytes=raw_bytes,
        content_type=content_type,
        mode=mode,
        language=language,
        question=question,
        ocr_text=ocr_text,
        settings=settings,
    )
    return result.text


def _classify_http_error(status_code: int, provider_name: str, detail_msg: str = "") -> AIResult:
    lower_detail = detail_msg.lower()
    if status_code in (401, 403) or (
        status_code == 400 and ("api key" in lower_detail or "api_key" in lower_detail or "permission" in lower_detail)
    ):
        return AIResult(
            text=None,
            error_code="invalid_key",
            error_message=f"{provider_name} API key was rejected (HTTP {status_code}). Verify your API key configuration.",
            provider=provider_name.lower(),
        )
    if status_code == 429:
        return AIResult(
            text=None,
            error_code="rate_limited",
            error_message=f"{provider_name} rate limit reached (HTTP 429). Please wait a moment and try again.",
            provider=provider_name.lower(),
        )
    if status_code == 503:
        return AIResult(
            text=None,
            error_code="api_error",
            error_message=f"{provider_name} is temporarily unavailable (HTTP 503). Please try again in a moment.",
            provider=provider_name.lower(),
        )
    return AIResult(
        text=None,
        error_code="api_error",
        error_message=f"{provider_name} returned an error (HTTP {status_code}).",
        provider=provider_name.lower(),
    )


async def _call_gemini(
    *,
    api_key: str,
    model: str = DEFAULT_GEMINI_MODEL,
    system_instruction: str,
    user_text: str,
    image_bytes: Optional[bytes] = None,
    image_mime: Optional[str] = None,
) -> AIResult:
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    parts: List[Dict[str, Any]] = [{"text": user_text}]
    if image_bytes and image_mime:
        parts.append(
            {
                "inline_data": {
                    "mime_type": _normalize_image_mime(image_mime),
                    "data": base64.b64encode(image_bytes).decode("ascii"),
                }
            }
        )

    payload = {
        "system_instruction": {"parts": [{"text": system_instruction}]},
        "contents": [{"role": "user", "parts": parts}],
    }
    headers = {
        "Content-Type": "application/json",
        "x-goog-api-key": api_key,
    }

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            for attempt in range(_GEMINI_MAX_RETRIES + 1):
                resp = await client.post(url, headers=headers, json=payload)
                if resp.status_code >= 400:
                    detail = ""
                    try:
                        detail = str(resp.json().get("error", {}).get("message", ""))
                    except Exception:
                        detail = ""
                    safe_detail = detail.strip().replace("\n", " ")[:300]
                    logger.warning(
                        "AI provider HTTP error: provider=gemini model=%s status=%s attempt=%s detail=%s",
                        model,
                        resp.status_code,
                        attempt + 1,
                        safe_detail or "none",
                    )
                    if resp.status_code in _TRANSIENT_GEMINI_STATUS_CODES and attempt < _GEMINI_MAX_RETRIES:
                        await asyncio.sleep(_GEMINI_BASE_BACKOFF_SECONDS * (2 ** attempt))
                        continue
                    return _classify_http_error(resp.status_code, "Gemini", detail)

                data = resp.json()
                candidates = data.get("candidates") or []
                if candidates:
                    text_parts = candidates[0].get("content", {}).get("parts", [])
                    joined = "".join(p.get("text", "") for p in text_parts).strip()
                    if joined:
                        return AIResult(text=joined, provider="gemini")
                logger.warning(
                    "AI provider empty response: provider=gemini model=%s status=%s",
                    model,
                    resp.status_code,
                )
                return AIResult(
                    text=None,
                    error_code="api_error",
                    error_message="Gemini returned an empty response for this request.",
                    provider="gemini",
                )
    except httpx.TimeoutException:
        logger.warning("AI provider timeout: provider=gemini model=%s", model)
        return AIResult(
            text=None,
            error_code="network_error",
            error_message="Gemini request timed out. Check your internet connection and try again.",
            provider="gemini",
        )
    except httpx.RequestError as exc:
        logger.warning(
            "AI provider network error: provider=gemini model=%s error_type=%s",
            model,
            type(exc).__name__,
        )
        return AIResult(
            text=None,
            error_code="network_error",
            error_message="Unable to reach Gemini API due to a network error.",
            provider="gemini",
        )
    except Exception as exc:
        logger.warning(
            "AI provider unexpected error: provider=gemini model=%s error_type=%s",
            model,
            type(exc).__name__,
        )
        return AIResult(
            text=None,
            error_code="api_error",
            error_message="Unexpected error while processing Gemini response.",
            provider="gemini",
        )


async def _call_openai(
    *,
    api_key: str,
    system_instruction: str,
    user_text: str,
    image_bytes: Optional[bytes] = None,
    image_mime: Optional[str] = None,
) -> AIResult:
    url = "https://api.openai.com/v1/chat/completions"
    user_content: Any = user_text
    if image_bytes and image_mime:
        b64 = base64.b64encode(image_bytes).decode("ascii")
        user_content = [
            {"type": "text", "text": user_text},
            {"type": "image_url", "image_url": {"url": f"data:{_normalize_image_mime(image_mime)};base64,{b64}"}},
        ]

    payload = {
        "model": "gpt-4o-mini",
        "messages": [
            {"role": "system", "content": system_instruction},
            {"role": "user", "content": user_content},
        ],
        "max_tokens": 450,
    }
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                url,
                headers={"Authorization": f"Bearer {api_key}"},
                json=payload,
            )
            if resp.status_code >= 400:
                return _classify_http_error(resp.status_code, "OpenAI")
            data = resp.json()
            choices = data.get("choices") or []
            if choices:
                content = choices[0].get("message", {}).get("content", "").strip()
                if content:
                    return AIResult(text=content, provider="openai")
            return AIResult(
                text=None,
                error_code="api_error",
                error_message="OpenAI returned an empty response.",
                provider="openai",
            )
    except httpx.RequestError:
        return AIResult(
            text=None,
            error_code="network_error",
            error_message="Unable to reach OpenAI API due to a network error.",
            provider="openai",
        )
    except Exception:
        return AIResult(
            text=None,
            error_code="api_error",
            error_message="Unexpected error while processing OpenAI response.",
            provider="openai",
        )


async def _call_sarvam(
    *,
    api_key: str,
    system_instruction: str,
    user_text: str,
) -> AIResult:
    url = "https://api.sarvam.ai/v1/chat/completions"
    payload = {
        "model": "sarvam-m",
        "messages": [
            {"role": "system", "content": system_instruction},
            {"role": "user", "content": user_text},
        ],
        "max_tokens": 450,
    }
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                url,
                headers={"api-subscription-key": api_key, "Content-Type": "application/json"},
                json=payload,
            )
            if resp.status_code >= 400:
                return _classify_http_error(resp.status_code, "Sarvam")
            data = resp.json()
            choices = data.get("choices") or []
            if choices:
                content = choices[0].get("message", {}).get("content", "").strip()
                if content:
                    return AIResult(text=content, provider="sarvam")
            return AIResult(
                text=None,
                error_code="api_error",
                error_message="Sarvam returned an empty response.",
                provider="sarvam",
            )
    except httpx.RequestError:
        return AIResult(
            text=None,
            error_code="network_error",
            error_message="Unable to reach Sarvam API due to a network error.",
            provider="sarvam",
        )
    except Exception:
        return AIResult(
            text=None,
            error_code="api_error",
            error_message="Unexpected error while processing Sarvam response.",
            provider="sarvam",
        )
