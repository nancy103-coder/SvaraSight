from functools import lru_cache
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application configuration loaded safely from environment variables.

    Starts cleanly even when no .env file or external API keys exist.
    """

    app_name: str = "SVARASIGHT API"
    app_version: str = "0.1.0"
    environment: str = "development"
    log_level: str = "info"

    # Optional external AI provider keys (never hardcoded)
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"
    openai_api_key: str = ""
    sarvam_api_key: str = ""

    # Upload limits & CORS
    max_upload_size_mb: int = 10
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000,http://localhost:5173"
    cors_origin_regex: str = ""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origin_list(self) -> List[str]:
        origins: List[str] = []
        for raw_origin in self.cors_origins.split(","):
            origin = raw_origin.strip().rstrip("/")
            if not origin:
                continue
            if not origin.startswith(("http://", "https://")):
                origin = f"https://{origin}"
            origins.append(origin)
        return origins

    @property
    def configured_providers(self) -> dict[str, bool]:
        return {
            "gemini": bool(self.gemini_api_key.strip()),
            "openai": bool(self.openai_api_key.strip()),
            "sarvam": bool(self.sarvam_api_key.strip()),
        }

    @property
    def has_any_ai_key(self) -> bool:
        return any(self.configured_providers.values())


@lru_cache
def get_settings() -> Settings:
    return Settings()
