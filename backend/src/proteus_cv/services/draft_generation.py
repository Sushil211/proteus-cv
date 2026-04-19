from __future__ import annotations

from sqlalchemy.orm import Session

from proteus_cv.db.models import DraftDocument, JobPost, Profile, ProfileFragment, TailoringRun
from proteus_cv.config import get_settings
from proteus_cv.domain.enums import DocumentType
from proteus_cv.domain.enums import DraftStatus
from proteus_cv.domain.schemas import RequirementMatch
from proteus_cv.providers.llm import create_tailoring_provider, get_tailoring_provider
from proteus_cv.services.draft_sanitizer import strip_fragment_annotations


def generate_draft_documents(
    *,
    session: Session,
    tailoring_run: TailoringRun,
    profile: Profile,
    job_post: JobPost,
    fragments: list[ProfileFragment],
    requirement_matches: list[RequirementMatch],
) -> list[DraftDocument]:
    settings = get_settings()
    doc_types = [DocumentType(doc_type) for doc_type in tailoring_run.evidence_pack.get("doc_types", [])]
    primary_provider = get_tailoring_provider()
    providers_to_try = [primary_provider]
    fallback_name = settings.llm_fallback_provider.strip().lower()
    if fallback_name and fallback_name != primary_provider.provider_name:
        providers_to_try.append(create_tailoring_provider(fallback_name))

    payloads = None
    errors: list[str] = []
    for provider in providers_to_try:
        for attempt in range(1, settings.llm_max_attempts + 1):
            try:
                payloads = provider.generate_documents(
                    profile=profile,
                    job_post=job_post,
                    fragments=fragments,
                    requirement_matches=requirement_matches,
                    doc_types=doc_types,
                )
                break
            except Exception as exc:
                errors.append(f"{provider.provider_name} attempt {attempt}: {exc}")
        if payloads is not None:
            break

    if payloads is None:
        raise RuntimeError(
            "All tailoring providers failed. " + " | ".join(errors)
        )

    payloads = _stabilize_payloads(
        payloads=payloads,
        profile=profile,
        job_post=job_post,
        fragments=fragments,
        requirement_matches=requirement_matches,
        doc_types=doc_types,
    )

    created: list[DraftDocument] = []
    for payload in payloads:
        draft = DraftDocument(
            tailoring_run_id=tailoring_run.id,
            user_id=tailoring_run.user_id,
            doc_type=payload.doc_type.value,
            title=payload.title,
            body_markdown=strip_fragment_annotations(payload.body_markdown),
            structured_json=payload.structured_json,
            citations=[citation.model_dump() for citation in payload.citations],
            status=DraftStatus.DRAFT.value,
        )
        session.add(draft)
        created.append(draft)
    session.commit()
    for draft in created:
        session.refresh(draft)
    return created


def _stabilize_payloads(
    *,
    payloads,
    profile: Profile,
    job_post: JobPost,
    fragments: list[ProfileFragment],
    requirement_matches: list[RequirementMatch],
    doc_types: list[DocumentType],
):
    heuristic_provider = create_tailoring_provider("heuristic")
    heuristic_payloads = {
        payload.doc_type: payload
        for payload in heuristic_provider.generate_documents(
            profile=profile,
            job_post=job_post,
            fragments=fragments,
            requirement_matches=requirement_matches,
            doc_types=doc_types,
        )
    }
    stabilized = []
    for payload in payloads:
        if _payload_needs_grounded_fallback(payload):
            heuristic_payload = heuristic_payloads.get(payload.doc_type)
            if heuristic_payload is not None:
                stabilized.append(heuristic_payload)
                continue
        stabilized.append(payload)
    return stabilized


def _payload_needs_grounded_fallback(payload) -> bool:
    if not payload.citations:
        return True
    if payload.doc_type == DocumentType.RESUME:
        lines = [line.strip() for line in payload.body_markdown.splitlines()]
        bullets = [line for line in lines if line.startswith("- ")]
        return len(bullets) < 2
    if payload.doc_type == DocumentType.COVER_LETTER:
        return len(payload.citations) < 1
    return False
