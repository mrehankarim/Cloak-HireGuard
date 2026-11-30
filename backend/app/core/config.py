from functools import lru_cache
from pathlib import Path
from typing import Optional

from pydantic_settings import BaseSettings, SettingsConfigDict

_BACKEND_DIR = Path(__file__).resolve().parents[2]
_PROJECT_DIR = Path(__file__).resolve().parents[3]
_BACKEND_ENV = _BACKEND_DIR / ".env"
_PROJECT_ENV = _PROJECT_DIR / ".env"


class Settings(BaseSettings):
    APP_NAME: str = "HireGuard AI"
    DEBUG: bool = False

    MONGODB_URI: str
    MONGODB_DB_NAME: str = "hireguard"

    SECRET_KEY: str
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 8

    QDRANT_CLUSTER_ENDPOINT: Optional[str] = None
    QDRANT_API_KEY: Optional[str] = None
    QDRANT_COLLECTION_NAME: str = "hr_policies"

    EMBEDDING_MODEL: str = "all-MiniLM-L6-v2"
    EMBEDDING_DIM: int = 384
    UPLOAD_DIR: str = str(_BACKEND_DIR / "data" / "uploads")

    GROQ_API_KEY: Optional[str] = None
    GROQ_MODEL: str = "openai/gpt-oss-120b"
    OPENAI_API_KEY: Optional[str] = None
    OPENAI_MODEL: str = "gpt-4o-mini"

    model_config = SettingsConfigDict(
        env_file=(str(_PROJECT_ENV), str(_BACKEND_ENV)),
        env_file_encoding="utf-8",
        extra="ignore",
    )


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
