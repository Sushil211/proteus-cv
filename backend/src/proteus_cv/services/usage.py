from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from proteus_cv.config import get_settings
from proteus_cv.db.models import CreditLedger, UsageEvent
from proteus_cv.domain.enums import UsageEventType
from proteus_cv.domain.schemas import UsageResponse


def record_usage(
    session: Session,
    *,
    user_id: str,
    event_type: UsageEventType,
    reference_id: str | None,
    quantity: int = 1,
) -> None:
    session.add(
        UsageEvent(
            user_id=user_id,
            event_type=event_type.value,
            reference_id=reference_id,
            quantity=quantity,
        )
    )
    session.commit()


def apply_credit_delta(
    session: Session,
    *,
    user_id: str,
    delta: int,
    reason: str,
    reference_id: str | None = None,
) -> None:
    session.add(
        CreditLedger(user_id=user_id, delta=delta, reason=reason, reference_id=reference_id)
    )
    session.commit()


def get_usage_summary(session: Session, user_id: str) -> UsageResponse:
    settings = get_settings()
    tracked_events = [UsageEventType.TAILORING_RUN.value, UsageEventType.EXPORT_CREATED.value]
    consumed_today = session.scalar(
        select(func.coalesce(func.sum(UsageEvent.quantity), 0)).where(
            UsageEvent.user_id == user_id,
            UsageEvent.created_at >= datetime.now(timezone.utc).replace(
                hour=0, minute=0, second=0, microsecond=0
            ),
            UsageEvent.event_type.in_(tracked_events),
        )
    )
    total_consumed = session.scalar(
        select(func.coalesce(func.sum(UsageEvent.quantity), 0)).where(
            UsageEvent.user_id == user_id, UsageEvent.event_type.in_(tracked_events)
        )
    )
    ledger_total = session.scalar(
        select(func.coalesce(func.sum(CreditLedger.delta), 0)).where(CreditLedger.user_id == user_id)
    )
    remaining = settings.max_free_credits + int(ledger_total or 0) - int(total_consumed or 0)
    return UsageResponse(
        remaining_credits=max(remaining, 0),
        consumed_today=int(consumed_today or 0),
        lifetime_generated=int(total_consumed or 0),
        billing_state="free_tier",
    )
