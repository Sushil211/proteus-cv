from proteus_cv.services.draft_sanitizer import (
    strip_fragment_annotations,
    strip_fragment_ids_for_validation,
)
from proteus_cv.services.text import extract_numbers


def test_strip_fragment_annotations_removes_inline_ids() -> None:
    body = (
        "- Built backend services. [fdc2044b-36dc-424a-8e64-c189ad191ef1]\n"
        "- Improved reliability. (Fragment ID: 0c2d9013-0304-46c4-a8bc-ad591b0def00)"
    )
    cleaned = strip_fragment_annotations(body)

    assert "fdc2044b-36dc-424a-8e64-c189ad191ef1" not in cleaned
    assert "0c2d9013-0304-46c4-a8bc-ad591b0def00" not in cleaned


def test_strip_fragment_ids_for_validation_prevents_uuid_numbers_from_counting() -> None:
    body = "Improved reliability. [0c2d9013-0304-46c4-a8bc-ad591b0def00]"

    assert extract_numbers(strip_fragment_ids_for_validation(body)) == set()
