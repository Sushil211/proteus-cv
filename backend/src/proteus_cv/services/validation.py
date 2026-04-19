from __future__ import annotations

from proteus_cv.db.models import DraftDocument, ProfileFragment
from proteus_cv.domain.enums import ValidationSeverity
from proteus_cv.domain.schemas import CoverageGap, ValidationFinding
from proteus_cv.services.draft_sanitizer import strip_fragment_ids_for_validation
from proteus_cv.services.text import extract_numbers


def validate_drafts(
    *,
    drafts: list[DraftDocument],
    selected_fragments: list[ProfileFragment],
    coverage_gaps: list[CoverageGap],
) -> list[ValidationFinding]:
    findings: list[ValidationFinding] = []
    fragment_by_id = {fragment.id: fragment for fragment in selected_fragments}
    grounded_numbers = set().union(*(extract_numbers(fragment.content) for fragment in selected_fragments))

    for draft in drafts:
        if not draft.citations:
            findings.append(
                ValidationFinding(
                    severity=ValidationSeverity.ERROR,
                    message=f"{draft.doc_type} is missing citations.",
                    fragment_ids=[],
                )
            )
            continue
        cited_ids = []
        for citation in draft.citations:
            fragment_id = citation["fragment_id"]
            cited_ids.append(fragment_id)
            if fragment_id not in fragment_by_id:
                findings.append(
                    ValidationFinding(
                        severity=ValidationSeverity.ERROR,
                        message=f"{draft.doc_type} cites an unknown fragment {fragment_id}.",
                        fragment_ids=[fragment_id],
                    )
                )
        draft_numbers = extract_numbers(strip_fragment_ids_for_validation(draft.body_markdown))
        unsupported_numbers = sorted(draft_numbers - grounded_numbers)
        if unsupported_numbers:
            findings.append(
                ValidationFinding(
                    severity=ValidationSeverity.WARNING,
                    message=(
                        f"{draft.doc_type} contains numbers not found in the cited evidence: "
                        f"{', '.join(unsupported_numbers)}."
                    ),
                    fragment_ids=cited_ids,
                )
            )

    for gap in coverage_gaps:
        findings.append(
            ValidationFinding(
                severity=ValidationSeverity.WARNING,
                message=f"Missing coverage for requirement '{gap.requirement}'. {gap.reason}",
                fragment_ids=[],
            )
        )

    deduped: list[ValidationFinding] = []
    seen: set[tuple[str, str]] = set()
    for finding in findings:
        key = (finding.severity.value, finding.message)
        if key in seen:
            continue
        seen.add(key)
        deduped.append(finding)

    return deduped
