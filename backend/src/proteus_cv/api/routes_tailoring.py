from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from proteus_cv.api.deps import get_current_user_id, get_db_session
from proteus_cv.api.serializers import draft_to_response, tailoring_run_to_response
from proteus_cv.config import get_settings
from proteus_cv.db.models import DraftDocument, Profile, TailoringRun
from proteus_cv.domain.schemas import DraftDocumentResponse, DraftDocumentUpdate, TailoringRunCreate, TailoringRunResponse
from proteus_cv.services.cache import build_tailoring_cache_key
from proteus_cv.services.draft_sanitizer import strip_fragment_annotations
from proteus_cv.services.job_post_service import get_job_post_or_404
from proteus_cv.services.profile_service import get_profile_or_404
from proteus_cv.workflows.tailoring import run_tailoring_pipeline
from proteus_cv.workflows.tasks import run_tailoring_job

router = APIRouter(tags=["tailoring"])


@router.post("/tailoring-runs", response_model=TailoringRunResponse, status_code=status.HTTP_201_CREATED)
def create_tailoring_run_route(
    payload: TailoringRunCreate,
    session: Session = Depends(get_db_session),
    user_id: str = Depends(get_current_user_id),
) -> TailoringRunResponse:
    settings = get_settings()
    profile = get_profile_or_404(session, user_id, payload.profile_id)
    job_post = get_job_post_or_404(session, user_id, payload.job_post_id)
    cache_key = build_tailoring_cache_key(
        profile_version=profile.version,
        jd_fingerprint=job_post.fingerprint,
        doc_types=[doc_type.value for doc_type in payload.doc_types],
        template_version=settings.template_version,
        prompt_version=settings.prompt_version,
        provider_policy_version=settings.provider_policy_version,
    )
    cached = session.scalar(
        select(TailoringRun)
        .where(
            TailoringRun.user_id == user_id,
            TailoringRun.cache_key == cache_key,
            TailoringRun.status == "review_ready",
        )
        .options(selectinload(TailoringRun.drafts))
    )
    if cached:
        return tailoring_run_to_response(cached)

    tailoring_run = TailoringRun(
        user_id=user_id,
        profile_id=payload.profile_id,
        job_post_id=payload.job_post_id,
        template_id=payload.template_id,
        cache_key=cache_key,
        evidence_pack={"doc_types": [doc_type.value for doc_type in payload.doc_types]},
    )
    session.add(tailoring_run)
    session.commit()
    session.refresh(tailoring_run)

    if settings.allow_inline_jobs:
        tailoring_run = run_tailoring_pipeline(session, tailoring_run)
        session.refresh(tailoring_run)
    else:
        run_tailoring_job.send(tailoring_run.id)

    refreshed = session.scalar(
        select(TailoringRun)
        .where(TailoringRun.id == tailoring_run.id)
        .options(selectinload(TailoringRun.drafts))
    )
    return tailoring_run_to_response(refreshed or tailoring_run)


@router.get("/tailoring-runs/{tailoring_run_id}", response_model=TailoringRunResponse)
def get_tailoring_run_route(
    tailoring_run_id: str,
    session: Session = Depends(get_db_session),
    user_id: str = Depends(get_current_user_id),
) -> TailoringRunResponse:
    tailoring_run = session.scalar(
        select(TailoringRun)
        .where(TailoringRun.id == tailoring_run_id, TailoringRun.user_id == user_id)
        .options(selectinload(TailoringRun.drafts))
    )
    if not tailoring_run:
        raise HTTPException(status_code=404, detail="Tailoring run not found")
    return tailoring_run_to_response(tailoring_run)


@router.patch("/draft-documents/{draft_id}", response_model=DraftDocumentResponse)
def update_draft_document_route(
    draft_id: str,
    payload: DraftDocumentUpdate,
    session: Session = Depends(get_db_session),
    user_id: str = Depends(get_current_user_id),
) -> DraftDocumentResponse:
    draft = session.scalar(
        select(DraftDocument).where(DraftDocument.id == draft_id, DraftDocument.user_id == user_id)
    )
    if not draft:
        raise HTTPException(status_code=404, detail="Draft document not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        if value is not None:
            if field == "body_markdown":
                value = strip_fragment_annotations(value)
            setattr(draft, field, value.value if hasattr(value, "value") else value)
    session.add(draft)
    session.commit()
    session.refresh(draft)
    return draft_to_response(draft)
