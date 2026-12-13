from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status

from app.config import Settings, get_settings
from app.schemas import LanguageCode, SafetyAnalyzeRequest, SafetyAnalyzeResponse
from app.services.ocr_service import extract_text_from_image
from app.services.safety_service import analyze_message_safety

router = APIRouter(prefix="/safety", tags=["safety"])

_ALLOWED_SCREENSHOT_TYPES = {"image/jpeg", "image/jpg", "image/png", "image/webp"}


@router.post("/analyze", response_model=SafetyAnalyzeResponse, summary="Analyze a message for common scam indicators")
async def analyze_safety(
    payload: SafetyAnalyzeRequest,
    settings: Settings = Depends(get_settings),
) -> SafetyAnalyzeResponse:
    if not payload.message.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Message text cannot be empty.",
        )
    return await analyze_message_safety(payload.message.strip(), payload.language, settings)


@router.post("/analyze-image", response_model=SafetyAnalyzeResponse, summary="Extract text from a screenshot and analyze for scam indicators")
async def analyze_safety_image(
    file: UploadFile = File(..., description="Screenshot image of a suspicious message."),
    language: LanguageCode = Form(default=LanguageCode.EN),
    settings: Settings = Depends(get_settings),
) -> SafetyAnalyzeResponse:
    content_type = (file.content_type or "").split(";")[0].strip().lower()
    if content_type not in _ALLOWED_SCREENSHOT_TYPES:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=f"Unsupported screenshot type '{content_type or 'unknown'}'. Use JPG, PNG, or WebP.",
        )
    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded screenshot is empty.")
    if len(raw_bytes) > settings.max_upload_size_mb * 1024 * 1024:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"Screenshot exceeds maximum allowed size of {settings.max_upload_size_mb} MB.",
        )
    ocr_result = extract_text_from_image(raw_bytes, language)
    extracted = str(ocr_result.get("extracted_text") or "").strip()
    if not extracted:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="No readable text was detected in this screenshot. Please upload a clearer screenshot or paste the message text.",
        )
    return await analyze_message_safety(extracted, language, settings)
