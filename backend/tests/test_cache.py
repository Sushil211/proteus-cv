from proteus_cv.services.cache import build_tailoring_cache_key


def test_cache_key_changes_when_prompt_version_changes() -> None:
    left = build_tailoring_cache_key(
        profile_version=2,
        jd_fingerprint="abc",
        doc_types=["resume", "cover_letter"],
        template_version="resume-v1",
        prompt_version="2026-04-18",
        provider_policy_version="default",
    )
    right = build_tailoring_cache_key(
        profile_version=2,
        jd_fingerprint="abc",
        doc_types=["resume", "cover_letter"],
        template_version="resume-v1",
        prompt_version="2026-04-19",
        provider_policy_version="default",
    )
    assert left != right

