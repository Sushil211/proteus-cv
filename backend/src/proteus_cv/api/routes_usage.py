from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from proteus_cv.api.deps import get_current_user_id, get_db_session
from proteus_cv.domain.schemas import UsageResponse
from proteus_cv.services.usage import get_usage_summary

router = APIRouter(tags=["usage"])


@router.get("/usage", response_model=UsageResponse)
def get_usage_route(
    session: Session = Depends(get_db_session),
    user_id: str = Depends(get_current_user_id),
) -> UsageResponse:
    return get_usage_summary(session, user_id)

