from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(ROOT_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    host: str = "127.0.0.1"
    port: int = 8787
    database_url: str = f"sqlite:///{(ROOT_DIR / 'data' / 'journal.db').as_posix()}"
    uploads_dir: str = str(ROOT_DIR / "uploads")
    frontend_dist: str = str(ROOT_DIR / "frontend" / "dist")
    cors_origins: str = "*"


@lru_cache
def get_settings() -> Settings:
    return Settings()
