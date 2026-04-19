from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from proteus_cv.api.deps import get_current_user_id, get_db_session
from proteus_cv.api.serializers import job_post_to_response
from proteus_cv.db.models import JobPost
from proteus_cv.domain.schemas import JobPostCreate, JobPostListResponse, JobPostResponse
from proteus_cv.services.job_post_service import create_job_post, get_job_post_or_404

router = APIRouter(tags=["job-posts"])


@router.get("/job-posts", response_model=JobPostListResponse)
def list_job_posts_route(
    session: Session = Depends(get_db_session),
    user_id: str = Depends(get_current_user_id),
) -> JobPostListResponse:
    items = session.scalars(
        select(JobPost).where(JobPost.user_id == user_id).order_by(JobPost.created_at.desc())
    ).all()
    return JobPostListResponse(items=[job_post_to_response(item) for item in items])


@router.post("/job-posts", response_model=JobPostResponse, status_code=status.HTTP_201_CREATED)
def create_job_post_route(
    payload: JobPostCreate,
    session: Session = Depends(get_db_session),
    user_id: str = Depends(get_current_user_id),
) -> JobPostResponse:
    if not payload.source_url and not payload.jd_text:
        raise HTTPException(status_code=400, detail="Provide a source URL or raw JD text.")
    return job_post_to_response(create_job_post(session, user_id, payload))


@router.get("/job-posts/{job_post_id}", response_model=JobPostResponse)
def get_job_post_route(
    job_post_id: str,
    session: Session = Depends(get_db_session),
    user_id: str = Depends(get_current_user_id),
) -> JobPostResponse:
    try:
        return job_post_to_response(get_job_post_or_404(session, user_id, job_post_id))
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
