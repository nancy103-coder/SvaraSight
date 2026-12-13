from fastapi import APIRouter, Depends, HTTPException, Response, status

from app.config import Settings, get_settings
from app.schemas import AssistantRequest, AssistantResponse, CapabilitiesResponse, TTSRequest
from app.services.ai_provider import synthesize_sarvam_tts
from app.services.assistant_service import (
    MODE_CAPABILITIES,
    SUPPORTED_LANGUAGES,
    process_assistant_query,
)

router = APIRouter(prefix="/assistant", tags=["assistant"])


@router.get("/capabilities", response_model=CapabilitiesResponse, summary="List supported modes and languages")
async def get_capabilities() -> CapabilitiesResponse:
    return CapabilitiesResponse(
        languages=SUPPORTED_LANGUAGES,
        modes=MODE_CAPABILITIES,
    )


@router.post("/query", response_model=AssistantResponse, summary="Process a voice or text assistant request")
async def query_assistant(
    payload: AssistantRequest,
    settings: Settings = Depends(get_settings),
) -> AssistantResponse:
    if not payload.prompt.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Prompt text cannot be empty or whitespace only.",
        )
    return await process_assistant_query(payload, settings)


@router.post("/tts", summary="Synthesize natural speech via Sarvam Bulbul V4 Flash")
async def text_to_speech(
    payload: TTSRequest,
    settings: Settings = Depends(get_settings),
) -> Response:
    if not payload.text.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Text cannot be empty or whitespace only.",
        )
    result = await synthesize_sarvam_tts(
        text=payload.text.strip(),
        language=payload.language,
        pace=payload.pace,
        settings=settings,
    )
    if not result.audio_bytes:
        raise HTTPException(
            status_code=result.status_code,
            detail=result.error_message or "Text-to-speech synthesis failed.",
        )
    return Response(
        content=result.audio_bytes,
        media_type=result.content_type,
        headers={"Cache-Control": "no-store"},
    )
