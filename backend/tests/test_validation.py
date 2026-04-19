from proteus_cv.db.models import DraftDocument, ProfileFragment
from proteus_cv.domain.schemas import CoverageGap
from proteus_cv.services.validation import validate_drafts


def test_validation_flags_unsupported_numbers() -> None:
    fragment = ProfileFragment(
        id="frag-1",
        profile_id="profile",
        user_id="user",
        fragment_type="experience",
        content="Improved deployment throughput by 20% using CI automation.",
        normalized_text="improved deployment throughput by 20% using ci automation.",
        skills=["ci"],
        provenance={},
        metadata_json={},
    )
    draft = DraftDocument(
        id="draft-1",
        tailoring_run_id="run",
        user_id="user",
        doc_type="resume",
        title="Resume",
        body_markdown="## Summary\nImproved throughput by 35%",
        structured_json={},
        citations=[{"fragment_id": "frag-1", "rationale": "Grounding"}],
        status="draft",
    )

    findings = validate_drafts(drafts=[draft], selected_fragments=[fragment], coverage_gaps=[])

    assert any("35%" in finding.message for finding in findings)


def test_validation_turns_coverage_gaps_into_warnings() -> None:
    findings = validate_drafts(
        drafts=[],
        selected_fragments=[],
        coverage_gaps=[CoverageGap(requirement="kubernetes", priority="must", reason="No match")],
    )

    assert findings[0].severity == "warning"

