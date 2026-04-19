from __future__ import annotations

from proteus_cv.db.models import DraftDocument, ExportArtifact, JobPost, Profile, TailoringRun
from proteus_cv.domain.enums import (
    DocumentType,
    DraftStatus,
    ExportArtifactStatus,
    FragmentType,
    RequirementPriority,
    TailoringRunStatus,
    ValidationSeverity,
)
from proteus_cv.domain.schemas import (
    CoverageGap,
    DraftCitation,
    DraftDocumentResponse,
    EvidenceItem,
    ExportArtifactResponse,
    JobPostResponse,
    ProfileDetailResponse,
    ProfileFragmentResponse,
    ProfileResponse,
    ProfileSourceResponse,
    RequirementMatch,
    TailoringRunResponse,
    ValidationFinding,
)
from proteus_cv.services.draft_sanitizer import strip_fragment_annotations, strip_fragment_ids_for_validation
from proteus_cv.services.text import extract_numbers


def profile_to_response(profile: Profile) -> ProfileResponse:
    return ProfileResponse.model_validate(profile)


def profile_to_detail_response(profile: Profile) -> ProfileDetailResponse:
    return ProfileDetailResponse(
        **profile_to_response(profile).model_dump(),
        sources=[ProfileSourceResponse.model_validate(source) for source in profile.sources],
        fragments=[
            ProfileFragmentResponse(
                id=fragment.id,
                profile_id=fragment.profile_id,
                fragment_type=FragmentType(fragment.fragment_type),
                title=fragment.title,
                organization=fragment.organization,
                content=fragment.content,
                normalized_text=fragment.normalized_text,
                skills=fragment.skills,
                provenance=fragment.provenance,
                metadata_json=fragment.metadata_json,
                created_at=fragment.created_at,
            )
            for fragment in profile.fragments
        ],
    )


def job_post_to_response(job_post: JobPost) -> JobPostResponse:
    return JobPostResponse.model_validate(job_post)


def draft_to_response(draft: DraftDocument) -> DraftDocumentResponse:
    return DraftDocumentResponse(
        id=draft.id,
        tailoring_run_id=draft.tailoring_run_id,
        doc_type=DocumentType(draft.doc_type),
        title=draft.title,
        body_markdown=strip_fragment_annotations(draft.body_markdown),
        structured_json=draft.structured_json,
        citations=[DraftCitation.model_validate(citation) for citation in draft.citations],
        status=DraftStatus(draft.status),
        created_at=draft.created_at,
        updated_at=draft.updated_at,
    )


def _filtered_validation_findings(tailoring_run: TailoringRun) -> list[ValidationFinding]:
    evidence_pack = tailoring_run.evidence_pack or {}
    selected_evidence = evidence_pack.get("selected_evidence", [])
    grounded_numbers = set().union(
        *(extract_numbers(item.get("content", "")) for item in selected_evidence if isinstance(item, dict))
    )
    drafts_by_type = {
        draft.doc_type: draft for draft in tailoring_run.drafts
    }
    filtered: list[ValidationFinding] = []
    seen: set[tuple[str, str]] = set()

    for item in tailoring_run.validation_findings or []:
        finding = ValidationFinding(
            severity=ValidationSeverity(item["severity"]),
            message=item["message"],
            fragment_ids=item.get("fragment_ids", []),
        )
        if "contains numbers not found in the cited evidence" in finding.message:
            doc_type = finding.message.split(" contains numbers", 1)[0]
            draft = drafts_by_type.get(doc_type)
            if draft:
                unsupported_numbers = sorted(
                    extract_numbers(strip_fragment_ids_for_validation(strip_fragment_annotations(draft.body_markdown)))
                    - grounded_numbers
                )
                if not unsupported_numbers:
                    continue
        key = (finding.severity.value, finding.message)
        if key in seen:
            continue
        seen.add(key)
        filtered.append(finding)

    return filtered


def tailoring_run_to_response(tailoring_run: TailoringRun) -> TailoringRunResponse:
    evidence_pack = tailoring_run.evidence_pack or {}
    return TailoringRunResponse(
        id=tailoring_run.id,
        profile_id=tailoring_run.profile_id,
        job_post_id=tailoring_run.job_post_id,
        template_id=tailoring_run.template_id,
        status=TailoringRunStatus(tailoring_run.status),
        progress_percentage=tailoring_run.progress_percentage,
        coverage_score=tailoring_run.coverage_score,
        missing_skills=tailoring_run.missing_skills or [],
        evidence_pack={
            "selected_fragment_ids": evidence_pack.get("selected_fragment_ids", []),
            "selected_evidence": evidence_pack.get("selected_evidence", []),
        },
        requirement_matches=[
            RequirementMatch(
                requirement=item["requirement"],
                priority=RequirementPriority(item["priority"]),
                matched_fragment_ids=item.get("matched_fragment_ids", []),
                score=item.get("score", 0.0),
            )
            for item in evidence_pack.get("requirement_matches", [])
        ],
        coverage_gaps=[
            CoverageGap(
                requirement=item["requirement"],
                priority=RequirementPriority(item["priority"]),
                reason=item["reason"],
            )
            for item in evidence_pack.get("coverage_gaps", [])
        ],
        validation_findings=_filtered_validation_findings(tailoring_run),
        draft_documents=[draft_to_response(draft) for draft in tailoring_run.drafts],
        created_at=tailoring_run.created_at,
        updated_at=tailoring_run.updated_at,
        error_message=tailoring_run.error_message,
    )


def export_to_response(artifact: ExportArtifact) -> ExportArtifactResponse:
    return ExportArtifactResponse(
        id=artifact.id,
        tailoring_run_id=artifact.tailoring_run_id,
        status=ExportArtifactStatus(artifact.status),
        template_version=artifact.template_version,
        document_types=[DocumentType(doc_type) for doc_type in artifact.document_types],
        html_content=artifact.html_content,
        download_url=artifact.download_url,
        error_message=artifact.error_message,
        created_at=artifact.created_at,
        updated_at=artifact.updated_at,
    )


def fragment_to_evidence(fragment) -> EvidenceItem:
    return EvidenceItem(
        id=fragment.id,
        fragment_type=FragmentType(fragment.fragment_type),
        title=fragment.title,
        organization=fragment.organization,
        content=fragment.content,
        skills=fragment.skills,
        provenance=fragment.provenance,
    )
