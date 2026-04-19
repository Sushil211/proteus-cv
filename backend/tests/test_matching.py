from proteus_cv.db.models import JDRequirement, ProfileFragment
from proteus_cv.services.matching import build_match_bundle


def test_match_bundle_selects_fragments_with_skill_overlap() -> None:
    requirement = JDRequirement(category="skill", value="python", priority="must", job_post_id="job", user_id="user")
    fragment = ProfileFragment(
        id="frag-1",
        profile_id="profile",
        user_id="user",
        fragment_type="experience",
        content="Built backend services in Python and FastAPI for a payments platform.",
        normalized_text="built backend services in python and fastapi for a payments platform.",
        skills=["python", "fastapi"],
        provenance={},
        metadata_json={},
    )
    unrelated = ProfileFragment(
        id="frag-2",
        profile_id="profile",
        user_id="user",
        fragment_type="experience",
        content="Led hiring operations and onboarding workflows.",
        normalized_text="led hiring operations and onboarding workflows.",
        skills=[],
        provenance={},
        metadata_json={},
    )

    bundle = build_match_bundle(requirements=[requirement], fragments=[fragment, unrelated])

    assert bundle.coverage_score == 100.0
    assert bundle.requirement_matches[0].matched_fragment_ids == ["frag-1"]
    assert bundle.missing_skills == []


def test_match_bundle_fallback_prefers_informative_resume_fragments() -> None:
    requirement = JDRequirement(category="role", value="software engineer", priority="must", job_post_id="job", user_id="user")
    summary = ProfileFragment(
        id="frag-summary",
        profile_id="profile",
        user_id="user",
        fragment_type="summary",
        content="Software engineer with broad experience.",
        normalized_text="software engineer with broad experience.",
        skills=["software engineer"],
        provenance={},
        metadata_json={},
    )
    contact = ProfileFragment(
        id="frag-contact",
        profile_id="profile",
        user_id="user",
        fragment_type="experience",
        content="ada@example.com | https://github.com/ada",
        normalized_text="ada example com https github com ada",
        skills=[],
        provenance={},
        metadata_json={},
    )
    project = ProfileFragment(
        id="frag-project",
        profile_id="profile",
        user_id="user",
        source_id="source-1",
        fragment_type="project",
        content="Built distributed backend services in Python and Docker for a storage platform.",
        normalized_text="built distributed backend services in python and docker for a storage platform.",
        skills=["python", "docker", "storage"],
        provenance={},
        metadata_json={},
    )

    bundle = build_match_bundle(requirements=[requirement], fragments=[summary, contact, project])

    assert bundle.selected_fragments[0].id == "frag-project"
    assert "frag-contact" not in [fragment.id for fragment in bundle.selected_fragments[:2]]
