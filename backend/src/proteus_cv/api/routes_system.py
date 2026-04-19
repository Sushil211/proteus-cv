from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from proteus_cv.api.deps import get_current_user_id, get_db_session
from proteus_cv.config import get_settings
from proteus_cv.domain.schemas import DemoSeedResponse, ProviderStatusResponse, RuntimeStatusResponse
from proteus_cv.providers.llm import get_tailoring_provider
from proteus_cv.services.demo import seed_demo_workspace
from proteus_cv.services.storage import storage_mode

router = APIRouter(tags=["system"])


@router.get("/system/runtime-status", response_model=RuntimeStatusResponse)
def runtime_status_route(
    user_id: str = Depends(get_current_user_id),
) -> RuntimeStatusResponse:
    settings = get_settings()
    del user_id
    return RuntimeStatusResponse(
        auth_mode="supabase" if settings.supabase_url and settings.supabase_anon_key else "development",
        provider=settings.llm_provider,
        fallback_provider=settings.llm_fallback_provider,
        storage_mode=storage_mode(),
        supabase_configured=bool(settings.supabase_url and settings.supabase_anon_key),
        upload_limit_mb=settings.max_upload_size_mb,
    )


@router.post("/system/provider-check", response_model=ProviderStatusResponse)
def provider_check_route(
    user_id: str = Depends(get_current_user_id),
) -> ProviderStatusResponse:
    del user_id
    provider = get_tailoring_provider()
    return provider.verify_connection()


@router.post("/demo/seed", response_model=DemoSeedResponse)
def seed_demo_route(
    session: Session = Depends(get_db_session),
    user_id: str = Depends(get_current_user_id),
) -> DemoSeedResponse:
    return seed_demo_workspace(session, user_id)
