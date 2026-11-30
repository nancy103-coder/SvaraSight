from fastapi import APIRouter, Depends, HTTPException, status

from app.config import Settings, get_settings
from app.schemas import AssistantRequest, AssistantResponse, CapabilitiesResponse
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
