"""Application configuration via environment variables."""

from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Central configuration for MedCBME backend."""

    APP_NAME: str = "MedCBME API"
    API_V1_PREFIX: str = "/api/v1"
    APP_ENC_KEY: str = "MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY="
    SESSION_SECRET: str = "dev-session-secret-change-in-production-32bytes"
    DATABASE_URL: str = "sqlite:///./med_cbme.db"
    COOKIE_SECURE: bool = False
    SESSION_TTL_HOURS: int = 24
    CORS_ORIGINS: str = "http://localhost:3000"
    AUTO_SEED: bool = True

    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    @property
    def session_cookie_name(self) -> str:
        return "__Host-session" if self.COOKIE_SECURE else "medcbme_session"


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached settings instance."""
    return Settings()
