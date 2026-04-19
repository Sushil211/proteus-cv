from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from proteus_cv.db.models import JobPost, Profile, TailoringRun
from proteus_cv.domain.schemas import DemoSeedResponse, JobPostCreate, ProfileCreate, ProfileSourceCreate
from proteus_cv.services.job_post_service import create_job_post
from proteus_cv.services.profile_normalization import normalize_sources_to_fragments
from proteus_cv.services.profile_service import add_profile_source, create_profile
from proteus_cv.workflows.tailoring import run_tailoring_pipeline


def seed_demo_workspace(session: Session, user_id: str) -> DemoSeedResponse:
    existing_profile = session.scalar(
        select(Profile).where(Profile.user_id == user_id).order_by(Profile.created_at.asc())
    )
    if existing_profile:
        existing_job = session.scalar(
            select(JobPost).where(JobPost.user_id == user_id).order_by(JobPost.created_at.asc())
        )
        existing_run = session.scalar(
            select(TailoringRun).where(TailoringRun.user_id == user_id).order_by(TailoringRun.created_at.asc())
        )
        return DemoSeedResponse(
            profile_id=existing_profile.id,
            job_post_id=existing_job.id if existing_job else "",
            tailoring_run_id=existing_run.id if existing_run else None,
        )

    profile = create_profile(
        session,
        user_id,
        ProfileCreate(
            title="Avery Shah",
            headline="Senior Platform Engineer",
            summary=(
                "Platform engineer focused on Python, FastAPI, React, PostgreSQL, Redis, "
                "Docker, and developer infrastructure."
            ),
            location="Bengaluru, India",
            target_roles=["Senior Backend Engineer", "Platform Engineer"],
        ),
    )
    add_profile_source(
        session,
        user_id,
        ProfileSourceCreate(
            profile_id=profile.id,
            source_type="txt",
            file_name="demo-master-profile.txt",
            raw_text=(
                "- Built Python and FastAPI services for internal developer platforms used by 120+ engineers.\n"
                "- Delivered React operational dashboards and improved deployment throughput by 28%.\n"
                "- Managed PostgreSQL, Redis, Docker, CI/CD, and incident response for production systems.\n"
                "- Partnered with product and recruiting teams to translate platform roadmap into delivery milestones."
            ),
            metadata_json={"seeded": True},
        ),
    )
    normalize_sources_to_fragments(session, profile)
    job_post = create_job_post(
        session,
        user_id,
        JobPostCreate(
            jd_text=(
                "Senior Backend Engineer\n"
                "Required: Python, FastAPI, PostgreSQL, Docker, Redis.\n"
                "Preferred: React and developer platform experience."
            )
        ),
    )
    run = TailoringRun(
        user_id=user_id,
        profile_id=profile.id,
        job_post_id=job_post.id,
        template_id="default",
        cache_key=f"demo-{profile.id}-{job_post.id}",
        evidence_pack={"doc_types": ["resume", "cover_letter"]},
    )
    session.add(run)
    session.commit()
    session.refresh(run)
    run_tailoring_pipeline(session, run)
    return DemoSeedResponse(profile_id=profile.id, job_post_id=job_post.id, tailoring_run_id=run.id)
