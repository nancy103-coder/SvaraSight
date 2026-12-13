from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status

from app.config import Settings, get_settings
from app.schemas import AssistantMode, LanguageCode, VisionUploadResponse
from app.services.assistant_service import process_vision_upload

router = APIRouter(prefix="/vision", tags=["vision"])

ALLOWED_IMAGE_TYPES = {
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
    "image/gif",
}

ALLOWED_DOCUMENT_TYPES = {
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
}


@router.post("/upload", response_model=VisionUploadResponse, summary="Upload an image or document (PDF/DOCX) for accessible OCR or AI vision analysis")
async def upload_image(
    file: UploadFile = File(..., description="Image, PDF, or DOCX file."),
    mode: AssistantMode = Form(default=AssistantMode.SEEING_ASSISTANT),
    language: LanguageCode = Form(default=LanguageCode.EN),
    question: str = Form(default=""),
    settings: Settings = Depends(get_settings),
) -> VisionUploadResponse:
    content_type = (file.content_type or "").split(";")[0].strip().lower()
    filename_lower = (file.filename or "").lower()
    if content_type == "application/octet-stream" or not content_type:
        if filename_lower.endswith(".pdf"):
            content_type = "application/pdf"
        elif filename_lower.endswith(".docx"):
            content_type = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

    if content_type not in ALLOWED_IMAGE_TYPES and content_type not in ALLOWED_DOCUMENT_TYPES:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=f"Unsupported file type '{content_type or 'unknown'}'. Use JPG, PNG, WebP, PDF, or DOCX.",
        )

    raw_bytes = await file.read()
    size_bytes = len(raw_bytes)
    if size_bytes == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded image file is empty.",
        )

    max_bytes = settings.max_upload_size_mb * 1024 * 1024
    if size_bytes > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"Image exceeds maximum allowed size of {settings.max_upload_size_mb} MB.",
        )

    return await process_vision_upload(
        raw_bytes=raw_bytes,
        filename=file.filename or "capture.jpg",
        content_type=content_type,
        size_bytes=size_bytes,
        mode=mode,
        language=language,
        question=question.strip(),
        settings=settings,
    )
