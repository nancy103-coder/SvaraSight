from fastapi import APIRouter, Depends, HTTPException, status

from app.config import Settings, get_settings
from app.schemas import SafetyAnalyzeRequest, SafetyAnalyzeResponse
from app.services.safety_service import analyze_message_safety

router = APIRouter(prefix="/safety", tags=["safety"])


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
