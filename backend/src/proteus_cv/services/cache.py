from hashlib import sha256


def build_tailoring_cache_key(
    *,
    profile_version: int,
    jd_fingerprint: str,
    doc_types: list[str],
    template_version: str,
    prompt_version: str,
    provider_policy_version: str,
) -> str:
    payload = "|".join(
        [
            str(profile_version),
            jd_fingerprint,
            ",".join(sorted(doc_types)),
            template_version,
            prompt_version,
            provider_policy_version,
        ]
    )
    return sha256(payload.encode("utf-8")).hexdigest()

