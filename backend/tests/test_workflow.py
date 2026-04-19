from proteus_cv.config import get_settings
from proteus_cv.db.models import JobPost, Profile, ProfileSource, TailoringRun
from proteus_cv.services.profile_normalization import normalize_sources_to_fragments
from proteus_cv.workflows.tailoring import run_tailoring_pipeline


def test_tailoring_workflow_reaches_review_ready(session, monkeypatch) -> None:
    monkeypatch.setenv("PROTEUS_LLM_PROVIDER", "heuristic")
    get_settings.cache_clear()

    profile = Profile(
        user_id="user",
        title="Ada Lovelace",
        headline="Platform engineer",
        summary="Backend engineer focused on Python, FastAPI, and cloud platforms.",
    )
    session.add(profile)
    session.commit()
    session.refresh(profile)

    session.add(
        ProfileSource(
            profile_id=profile.id,
            user_id="user",
            source_type="txt",
            raw_text=(
                "- Built Python and FastAPI services for a payments platform.\n"
                "- Shipped React dashboards and improved CI pipelines by 20%.\n"
                "- Worked with Docker, PostgreSQL, and Redis in production."
            ),
        )
    )
    session.commit()
    normalize_sources_to_fragments(session, profile)

    job_post = JobPost(
        user_id="user",
        fingerprint="job-fingerprint",
        jd_text=(
            "Senior Backend Engineer\n"
            "Required: Python, FastAPI, PostgreSQL, Docker.\n"
            "Preferred: React."
        ),
        extracted_text=(
            "Senior Backend Engineer\n"
            "Required: Python, FastAPI, PostgreSQL, Docker.\n"
            "Preferred: React."
        ),
    )
    session.add(job_post)
    session.commit()
    session.refresh(job_post)

    run = TailoringRun(
        user_id="user",
        profile_id=profile.id,
        job_post_id=job_post.id,
        template_id="default",
        cache_key="cache",
        evidence_pack={"doc_types": ["resume", "cover_letter"]},
    )
    session.add(run)
    session.commit()
    session.refresh(run)

    result = run_tailoring_pipeline(session, run)
    session.refresh(result)

    assert result.status == "review_ready"
    assert result.coverage_score and result.coverage_score > 0
    assert len(result.drafts) == 2
    get_settings.cache_clear()
