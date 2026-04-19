from __future__ import annotations

import re

UUID_PATTERN = r"[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}"


def strip_fragment_annotations(text: str) -> str:
    cleaned = re.sub(rf"\s*\[{UUID_PATTERN}\]", "", text)
    cleaned = re.sub(rf"\s*\(Fragment ID:\s*{UUID_PATTERN}\)", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(rf"\s*Fragment ID:\s*{UUID_PATTERN}", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"[ \t]+\n", "\n", cleaned)
    cleaned = re.sub(r"\n{3,}", "\n\n", cleaned)
    return cleaned.strip()


def strip_fragment_ids_for_validation(text: str) -> str:
    return re.sub(UUID_PATTERN, "", text)
