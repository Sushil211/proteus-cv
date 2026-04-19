from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from proteus_cv.db.models import DraftDocument, JobPost, Profile, ProfileFragment, TailoringRun
from proteus_cv.domain.enums import TailoringRunStatus, UsageEventType
from proteus_cv.providers.scraper import get_scraper_provider
from proteus_cv.services.draft_generation import generate_draft_documents
from proteus_cv.services.jd_requirements import normalize_job_post_requirements
from proteus_cv.services.matching import build_match_bundle
from proteus_cv.services.profile_normalization import normalize_sources_to_fragments
from proteus_cv.services.usage import record_usage


def _commit_run(session: Session, tailoring_run: TailoringRun) -> None:
    session.add(tailoring_run)
    session.commit()
    session.refresh(tailoring_run)


def _set_status(
    session: Session, tailoring_run: TailoringRun, status: TailoringRunStatus, progress: int
) -> None:
    tailoring_run.status = status.value
    tailoring_run.progress_percentage = progress
    _commit_run(session, tailoring_run)


def run_tailoring_pipeline(session: Session, tailoring_run: TailoringRun) -> TailoringRun:
    profile = session.get(Profile, tailoring_run.profile_id)
    job_post = session.get(JobPost, tailoring_run.job_post_id)
    if not profile or not job_post:
        tailoring_run.status = TailoringRunStatus.FAILED.value
        tailoring_run.error_message = "Missing profile or job post for tailoring run."
        _commit_run(session, tailoring_run)
        return tailoring_run

    try:
        _set_status(session, tailoring_run, TailoringRunStatus.EXTRACTING_JD, 15)
        if not (job_post.extracted_text or job_post.jd_text):
            scraper = get_scraper_provider()
            result = scraper.extract(job_post.source_url or "")
            job_post.source_name = result.source_name or job_post.source_name
            if not result.success or not result.extracted_text:
                raise ValueError(result.error_message or "JD scraping failed.")
            job_post.extracted_text = result.extracted_text
            session.add(job_post)
            session.commit()

        _set_status(session, tailoring_run, TailoringRunStatus.NORMALIZING_JD, 35)
        requirements = normalize_job_post_requirements(session, job_post)
        normalize_sources_to_fragments(session, profile, increment_version=False)

        _set_status(session, tailoring_run, TailoringRunStatus.MATCHING_EVIDENCE, 55)
        fragments = session.scalars(
            select(ProfileFragment).where(ProfileFragment.profile_id == profile.id)
        ).all()
        match_bundle = build_match_bundle(requirements=requirements, fragments=fragments)
        tailoring_run.coverage_score = match_bundle.coverage_score
        tailoring_run.missing_skills = match_bundle.missing_skills
        tailoring_run.evidence_pack = {
            "doc_types": tailoring_run.evidence_pack.get("doc_types", []),
            "selected_fragment_ids": [fragment.id for fragment in match_bundle.selected_fragments],
            "selected_evidence": [
                {
                    "fragment_id": fragment.id,
                    "content": fragment.content,
                    "skills": fragment.skills,
                }
                for fragment in match_bundle.selected_fragments
            ],
            "requirement_matches": [
                match.model_dump() for match in match_bundle.requirement_matches
            ],
            "coverage_gaps": [gap.model_dump() for gap in match_bundle.coverage_gaps],
        }
        _commit_run(session, tailoring_run)

        _set_status(session, tailoring_run, TailoringRunStatus.GENERATING_DRAFTS, 75)
        session.query(DraftDocument).filter(DraftDocument.tailoring_run_id == tailoring_run.id).delete()
        session.commit()
        drafts = generate_draft_documents(
            session=session,
            tailoring_run=tailoring_run,
            profile=profile,
            job_post=job_post,
            fragments=match_bundle.selected_fragments,
            requirement_matches=match_bundle.requirement_matches,
        )

        _set_status(session, tailoring_run, TailoringRunStatus.VALIDATING, 90)
        from proteus_cv.services.validation import validate_drafts

        findings = validate_drafts(
            drafts=drafts,
            selected_fragments=match_bundle.selected_fragments,
            coverage_gaps=match_bundle.coverage_gaps,
        )
        tailoring_run.validation_findings = [finding.model_dump() for finding in findings]

        has_errors = any(finding.severity == "error" for finding in findings)
        tailoring_run.status = (
            TailoringRunStatus.FAILED.value if has_errors else TailoringRunStatus.REVIEW_READY.value
        )
        tailoring_run.progress_percentage = 100 if not has_errors else 95
        tailoring_run.error_message = (
            "Validation found blocking issues. Review validation findings."
            if has_errors
            else None
        )
        _commit_run(session, tailoring_run)
        record_usage(
            session,
            user_id=tailoring_run.user_id,
            event_type=UsageEventType.TAILORING_RUN,
            reference_id=tailoring_run.id,
        )
        return tailoring_run
    except Exception as exc:
        tailoring_run.status = TailoringRunStatus.FAILED.value
        tailoring_run.error_message = str(exc)
        _commit_run(session, tailoring_run)
        return tailoring_run
