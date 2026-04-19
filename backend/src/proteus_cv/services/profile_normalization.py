from __future__ import annotations

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from proteus_cv.db.models import Profile, ProfileFragment, ProfileSource
from proteus_cv.domain.enums import FragmentType
from proteus_cv.services.text import (
    clean_bullet,
    extract_skills,
    looks_like_contact_or_link,
    looks_like_resume_noise,
    merge_resume_lines,
    normalize_text,
)


def infer_fragment_type(text: str) -> FragmentType:
    lowered = normalize_text(text)
    if any(token in lowered for token in ["certified", "certification", "certificate"]):
        return FragmentType.CERTIFICATION
    if any(token in lowered for token in ["bachelor", "master", "university", "college", "education"]):
        return FragmentType.EDUCATION
    if any(token in lowered for token in ["skills", "tech stack", "tools", "languages:"]):
        return FragmentType.SKILL
    if any(token in lowered for token in ["project", "built", "developed", "shipped", "launched"]):
        return FragmentType.PROJECT
    return FragmentType.EXPERIENCE


def normalize_sources_to_fragments(
    session: Session,
    profile: Profile,
    *,
    increment_version: bool = True,
) -> int:
    sources = session.scalars(
        select(ProfileSource).where(ProfileSource.profile_id == profile.id).order_by(ProfileSource.created_at)
    ).all()
    session.execute(delete(ProfileFragment).where(ProfileFragment.profile_id == profile.id))

    created = 0
    if profile.summary:
        session.add(
            ProfileFragment(
                profile_id=profile.id,
                user_id=profile.user_id,
                fragment_type=FragmentType.SUMMARY.value,
                title="Profile Summary",
                content=profile.summary,
                normalized_text=normalize_text(profile.summary),
                skills=extract_skills(profile.summary),
                provenance={"source": "profile.summary"},
            )
        )
        created += 1

    for source in sources:
        merged_lines = merge_resume_lines(source.raw_text)
        for line_number, raw_line in enumerate(merged_lines, start=1):
            cleaned = clean_bullet(raw_line)
            if len(cleaned) < 12:
                continue
            if looks_like_resume_noise(cleaned) or looks_like_contact_or_link(cleaned):
                continue
            fragment_type = infer_fragment_type(cleaned)
            session.add(
                ProfileFragment(
                    profile_id=profile.id,
                    source_id=source.id,
                    user_id=profile.user_id,
                    fragment_type=fragment_type.value,
                    title=cleaned[:80],
                    content=cleaned,
                    normalized_text=normalize_text(cleaned),
                    skills=extract_skills(cleaned),
                    provenance={"line_number": line_number, "file_name": source.file_name},
                    metadata_json={"normalized_from_upload": True},
                )
            )
            created += 1

    if increment_version:
        profile.version += 1
        session.add(profile)
    session.commit()
    return created
