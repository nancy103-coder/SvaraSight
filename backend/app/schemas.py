from enum import Enum
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class LanguageCode(str, Enum):
    EN = "en"
    HI = "hi"
    KN = "kn"


class AssistantMode(str, Enum):
    SEEING_ASSISTANT = "seeing_assistant"
    DOCUMENT_READER = "document_reader"
    SMART_SHOPPING = "smart_shopping"
    PUBLIC_TRANSPORT = "public_transport"
    VOICE_FORMS = "voice_forms"
    DIGITAL_SAFETY = "digital_safety"
    PERSONAL_MEMORY = "personal_memory"


class ErrorDetail(BaseModel):
    code: str
    message: str
    details: Optional[Any] = None


class ErrorResponse(BaseModel):
    error: ErrorDetail


class HealthResponse(BaseModel):
    status: str
    service: str
    version: str
    environment: str
    timestamp: str
    ai_mode: str
    configured_providers: Dict[str, bool]
    ocr_available: bool = False


class AssistantRequest(BaseModel):
    prompt: str = Field(..., min_length=1, max_length=4000, description="User voice transcript or text prompt.")
    mode: AssistantMode = Field(default=AssistantMode.SEEING_ASSISTANT)
    language: LanguageCode = Field(default=LanguageCode.EN)
    context: Optional[Dict[str, Any]] = Field(default=None, description="Optional session history, extracted text, or accessibility context.")


class AssistantResponse(BaseModel):
    request_id: str
    mode: AssistantMode
    language: LanguageCode
    spoken_response: str
    headline: str
    action_hints: List[str]
    provider_mode: str
    response_source: str = "local-fallback"
    ai_available: bool = False
    disclaimer: Optional[str] = None
    timestamp: str


class VisionUploadResponse(BaseModel):
    request_id: str
    image_id: Optional[str] = None
    mode: AssistantMode
    language: LanguageCode
    filename: str
    content_type: str
    size_bytes: int
    spoken_summary: str
    detected_elements: List[str]
    safety_alerts: List[str]
    extracted_text: str = ""
    extracted_fields: Dict[str, Any] = Field(default_factory=dict)
    paragraphs: List[str] = Field(default_factory=list)
    ocr_confidence: Optional[float] = None
    document_quality: str = "unknown"
    ocr_available: bool = False
    ai_available: bool = False
    response_source: str = "unavailable"
    disclaimer: Optional[str] = None
    provider_mode: str
    timestamp: str


class SafetyAnalyzeRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=4000, description="Suspicious SMS, email, or payment prompt text.")
    language: LanguageCode = Field(default=LanguageCode.EN)


class SafetyAnalyzeResponse(BaseModel):
    request_id: str
    language: LanguageCode
    risk_level: str
    spoken_summary: str
    indicators: List[str]
    recommendations: List[str]
    disclaimer: str
    response_source: str
    ai_available: bool
    timestamp: str


class CapabilityItem(BaseModel):
    id: AssistantMode
    title: str
    description: str
    supports_vision: bool


class CapabilitiesResponse(BaseModel):
    languages: List[Dict[str, str]]
    modes: List[CapabilityItem]


class TTSRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=3500, description="Spoken text to synthesize.")
    language: LanguageCode = Field(default=LanguageCode.EN)
    pace: float = Field(default=1.0, ge=0.5, le=2.0)
