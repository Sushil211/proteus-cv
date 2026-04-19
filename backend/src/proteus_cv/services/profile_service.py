from sqlalchemy import select
from sqlalchemy.orm import Session

from proteus_cv.db.models import Profile, ProfileSource
from proteus_cv.domain.schemas import ProfileCreate, ProfileSourceCreate, ProfileUpdate


def create_profile(session: Session, user_id: str, payload: ProfileCreate) -> Profile:
    profile = Profile(user_id=user_id, **payload.model_dump())
    session.add(profile)
    session.commit()
    session.refresh(profile)
    return profile


def get_profile_or_404(session: Session, user_id: str, profile_id: str) -> Profile:
    profile = session.scalar(
        select(Profile).where(Profile.id == profile_id, Profile.user_id == user_id)
    )
    if not profile:
        raise ValueError("Profile not found")
    return profile


def update_profile(session: Session, profile: Profile, payload: ProfileUpdate) -> Profile:
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(profile, field, value)
    profile.version += 1
    session.add(profile)
    session.commit()
    session.refresh(profile)
    return profile


def add_profile_source(session: Session, user_id: str, payload: ProfileSourceCreate) -> ProfileSource:
    source = ProfileSource(user_id=user_id, **payload.model_dump())
    session.add(source)
    session.commit()
    session.refresh(source)
    return source

