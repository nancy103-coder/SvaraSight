import base64
from typing import Any, Dict, List, Optional
import httpx

from app.config import Settings
from app.schemas import AssistantMode, LanguageCode

_LANGUAGE_NAMES = {
    LanguageCode.EN: "English",
    LanguageCode.HI: "Hindi",
    LanguageCode.KN: "Kannada",
}


async def generate_ai_text(
    *,
    prompt: str,
    mode: AssistantMode,
    language: LanguageCode,
    settings: Settings,
    context: Optional[Dict[str, Any]] = None,
) -> Optional[str]:
    """Call configured Gemini, OpenAI, or Sarvam API for contextual accessibility responses."""
    lang_name = _LANGUAGE_NAMES.get(language, "English")
    history_lines: List[str] = []
    if context and isinstance(context.get("history"), list):
        for turn in context["history"][-6:]:
            role = turn.get("role", "user")
            text = str(turn.get("text", "")).strip()
            if text:
                history_lines.append(f"{role}: {text}")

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

    return None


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
    """Call configured Gemini or OpenAI vision model. Returns None if no key or request fails."""
    if not (settings.gemini_api_key.strip() or settings.openai_api_key.strip()):
        return None

    lang_name = _LANGUAGE_NAMES.get(language, "English")
    system_instruction = (
        f"You are SVARASIGHT, a voice-first accessibility assistant for a visually impaired user. "
        f"Active mode: {mode.value}. Respond in {lang_name}. "
        "Describe ONLY what is clearly visible in the image. If something is blurry, cut off, or uncertain, "
        "explicitly state the uncertainty. Never fabricate currency denominations, prices, expiry dates, medicine instructions, or live bus schedules."
    )
    prompt_text = (
        f"User question: {question or 'Describe what is visible and important for a visually impaired user.'}\n"
        + (f"OCR text detected: {ocr_text[:1200]}" if ocr_text else "No OCR text was detected locally.")
    )

    if settings.gemini_api_key.strip():
        return await _call_gemini(
            api_key=settings.gemini_api_key.strip(),
            system_instruction=system_instruction,
            user_text=prompt_text,
            image_bytes=raw_bytes,
            image_mime=content_type,
        )

    if settings.openai_api_key.strip():
        return await _call_openai(
            api_key=settings.openai_api_key.strip(),
            system_instruction=system_instruction,
            user_text=prompt_text,
            image_bytes=raw_bytes,
            image_mime=content_type,
        )

    return None


async def _call_gemini(
    *,
    api_key: str,
    system_instruction: str,
    user_text: str,
    image_bytes: Optional[bytes] = None,
    image_mime: Optional[str] = None,
) -> Optional[str]:
    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key={api_key}"
    parts: List[Dict[str, Any]] = [{"text": f"{system_instruction}\n\n{user_text}"}]
    if image_bytes and image_mime:
        parts.append(
            {
                "inline_data": {
                    "mime_type": image_mime,
                    "data": base64.b64encode(image_bytes).decode("ascii"),
                }
            }
        )

    try:
        async with httpx.AsyncClient(timeout=25.0) as client:
            resp = await client.post(url, json={"contents": [{"parts": parts}]})
            resp.raise_for_status()
            data = resp.json()
            candidates = data.get("candidates") or []
            if candidates:
                text_parts = candidates[0].get("content", {}).get("parts", [])
                return "".join(p.get("text", "") for p in text_parts).strip() or None
    except Exception:
        return None
    return None


async def _call_openai(
    *,
    api_key: str,
    system_instruction: str,
    user_text: str,
    image_bytes: Optional[bytes] = None,
    image_mime: Optional[str] = None,
) -> Optional[str]:
    url = "https://api.openai.com/v1/chat/completions"
    user_content: Any = user_text
    if image_bytes and image_mime:
        b64 = base64.b64encode(image_bytes).decode("ascii")
        user_content = [
            {"type": "text", "text": user_text},
            {"type": "image_url", "image_url": {"url": f"data:{image_mime};base64,{b64}"}},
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
        async with httpx.AsyncClient(timeout=25.0) as client:
            resp = await client.post(
                url,
                headers={"Authorization": f"Bearer {api_key}"},
                json=payload,
            )
            resp.raise_for_status()
            data = resp.json()
            choices = data.get("choices") or []
            if choices:
                return choices[0].get("message", {}).get("content", "").strip() or None
    except Exception:
        return None
    return None


async def _call_sarvam(
    *,
    api_key: str,
    system_instruction: str,
    user_text: str,
) -> Optional[str]:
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
        async with httpx.AsyncClient(timeout=25.0) as client:
            resp = await client.post(
                url,
                headers={"api-subscription-key": api_key, "Content-Type": "application/json"},
                json=payload,
            )
            resp.raise_for_status()
            data = resp.json()
            choices = data.get("choices") or []
            if choices:
                return choices[0].get("message", {}).get("content", "").strip() or None
    except Exception:
        return None
    return None
