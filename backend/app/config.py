"""Application configuration, loaded from environment / .env."""
from __future__ import annotations

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env", env_file_encoding="utf-8", extra="ignore"
    )

    # Database & cache
    database_url: str = "postgresql+asyncpg://aisre:aisre@localhost:5432/aisre"
    redis_url: str = "redis://localhost:6379/0"

    # Session / auth
    session_secret: str = "change-me"
    session_cookie_name: str = "aisre_session"
    session_max_age: int = 604800  # 7 days

    # GitHub OAuth
    github_client_id: str = ""
    github_client_secret: str = ""

    # URLs
    backend_url: str = "http://localhost:8000"
    frontend_url: str = "http://localhost:5173"

    # Kubernetes
    kubeconfig_path: str = ""  # empty => default (~/.kube/config)

    # Inventory sync
    sync_interval_minutes: int = 5

    # AI (foundation only in Month 1)
    ai_provider: str = "anthropic"
    anthropic_api_key: str = ""
    anthropic_model: str = "claude-sonnet-5"
    openai_api_key: str = ""
    openai_model: str = "gpt-4o"

    @property
    def github_oauth_configured(self) -> bool:
        return bool(self.github_client_id and self.github_client_secret)


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
