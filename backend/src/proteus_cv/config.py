from functools import lru_cache
from pathlib import Path

from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "Proteus CV API"
    environment: str = "development"
    database_url: str = "sqlite:///./proteus_cv.db"
    redis_url: str = "redis://localhost:6379/0"
    api_v1_prefix: str = "/v1"
    allow_inline_jobs: bool = True
    default_user_id: str = "demo-user"
    llm_provider: str = "heuristic"
    llm_fallback_provider: str = "heuristic"
    llm_max_attempts: int = 2
    openai_model: str = "gpt-4o-mini"
    gemini_model: str = "gemini-2.5-flash"
    storage_backend: str = "auto"
    supabase_upload_bucket: str = "profile-sources"
    supabase_export_bucket: str = "export-artifacts"
    openai_api_key: str | None = Field(
        default=None,
        validation_alias=AliasChoices("OPENAI_API_KEY", "PROTEUS_OPENAI_API_KEY"),
    )
    gemini_api_key: str | None = Field(
        default=None,
        validation_alias=AliasChoices("GEMINI_API_KEY", "PROTEUS_GEMINI_API_KEY"),
    )
    pdf_output_dir: str = str(Path("backend/.local/exports"))
    local_storage_dir: str = str(Path("backend/.local/storage"))
    max_upload_size_mb: int = 15
    max_profile_photo_size_mb: int = 2
    allow_development_auth: bool = True
    supabase_url: str | None = Field(
        default=None,
        validation_alias=AliasChoices(
            "SUPABASE_URL",
            "PROTEUS_SUPABASE_URL",
            "NEXT_PUBLIC_SUPABASE_URL",
        ),
    )
    supabase_anon_key: str | None = Field(
        default=None,
        validation_alias=AliasChoices(
            "SUPABASE_PUBLISHABLE_KEY",
            "SUPABASE_ANON_KEY",
            "PROTEUS_SUPABASE_PUBLISHABLE_KEY",
            "PROTEUS_SUPABASE_ANON_KEY",
            "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
            "NEXT_PUBLIC_SUPABASE_ANON_KEY",
        ),
    )
    supabase_service_role_key: str | None = Field(
        default=None,
        validation_alias=AliasChoices(
            "SUPABASE_SECRET_KEY",
            "SUPABASE_SERVICE_ROLE_KEY",
            "PROTEUS_SUPABASE_SECRET_KEY",
            "PROTEUS_SUPABASE_SERVICE_ROLE_KEY",
        ),
    )
    prompt_version: str = "2026-04-18"
    template_version: str = "resume-v1"
    provider_policy_version: str = "default"
    max_free_credits: int = 25
    public_app_url: str = "http://localhost:3000"
    api_cors_origins: list[str] = Field(
        default_factory=lambda: ["http://localhost:3000", "http://127.0.0.1:3000"]
    )

    model_config = SettingsConfigDict(
        env_file=(".env", ".env.local"),
        env_prefix="PROTEUS_",
        extra="ignore",
    )


@lru_cache
def get_settings() -> Settings:
    return Settings()
