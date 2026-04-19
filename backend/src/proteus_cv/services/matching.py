from __future__ import annotations

from dataclasses import dataclass

from proteus_cv.db.models import JDRequirement, ProfileFragment
from proteus_cv.domain.enums import FragmentType
from proteus_cv.domain.enums import RequirementPriority
from proteus_cv.domain.schemas import CoverageGap, RequirementMatch
from proteus_cv.services.text import (
    contains_action_verb,
    extract_numbers,
    looks_like_contact_or_link,
    looks_like_date_or_location_line,
    looks_like_resume_noise,
    text_overlap_score,
    tokenize,
)


@dataclass
class MatchBundle:
    requirement_matches: list[RequirementMatch]
    coverage_gaps: list[CoverageGap]
    selected_fragments: list[ProfileFragment]
    coverage_score: float
    missing_skills: list[str]


def _fragment_score(fragment: ProfileFragment, requirement: JDRequirement) -> float:
    score = text_overlap_score(fragment.normalized_text, requirement.value)
    if requirement.value in fragment.normalized_text:
        score += 1.0
    if requirement.value in fragment.skills:
        score += 1.0
    return score


def _informative_fragment_score(fragment: ProfileFragment) -> float:
    score = 0.0
    if fragment.fragment_type == FragmentType.EXPERIENCE.value:
        score += 5.0
    elif fragment.fragment_type == FragmentType.PROJECT.value:
        score += 4.5
    elif fragment.fragment_type == FragmentType.SKILL.value:
        score += 4.0
    elif fragment.fragment_type == FragmentType.EDUCATION.value:
        score += 1.5
    elif fragment.fragment_type == FragmentType.SUMMARY.value:
        score += 0.5

    if fragment.source_id:
        score += 2.0
    if fragment.skills:
        score += min(3.0, float(len(fragment.skills)))
    if contains_action_verb(fragment.content):
        score += 3.0
    if extract_numbers(fragment.content):
        score += 1.5

    token_count = len(tokenize(fragment.content))
    score += min(token_count / 8, 3.0)

    if looks_like_contact_or_link(fragment.content) or looks_like_resume_noise(fragment.content):
        score -= 12.0
    if looks_like_date_or_location_line(fragment.content) and token_count <= 8:
        score -= 6.0
    if token_count <= 3 and not fragment.skills and not contains_action_verb(fragment.content):
        score -= 4.0

    return score


def _supporting_fragments(fragments: list[ProfileFragment], excluded_ids: set[str]) -> list[ProfileFragment]:
    ranked = sorted(fragments, key=_informative_fragment_score, reverse=True)
    return [
        fragment
        for fragment in ranked
        if fragment.id not in excluded_ids and _informative_fragment_score(fragment) > 0
    ]


def build_match_bundle(
    *,
    requirements: list[JDRequirement],
    fragments: list[ProfileFragment],
) -> MatchBundle:
    selected_by_id: dict[str, ProfileFragment] = {}
    requirement_matches: list[RequirementMatch] = []
    coverage_gaps: list[CoverageGap] = []
    missing_skills: list[str] = []

    for requirement in requirements:
        ranked = sorted(
            (
                (
                    fragment,
                    _fragment_score(fragment, requirement),
                    _informative_fragment_score(fragment),
                )
                for fragment in fragments
            ),
            key=lambda item: (item[1], item[2]),
            reverse=True,
        )
        matched = [(fragment, score) for fragment, score, _ in ranked if score > 0]
        top = matched[:3]
        if top:
            for fragment, _ in top:
                selected_by_id[fragment.id] = fragment
        else:
            coverage_gaps.append(
                CoverageGap(
                    requirement=requirement.value,
                    priority=RequirementPriority(requirement.priority),
                    reason="No grounded profile fragment matched this requirement.",
                )
            )
            if requirement.category == "skill":
                missing_skills.append(requirement.value)

        requirement_matches.append(
            RequirementMatch(
                requirement=requirement.value,
                priority=RequirementPriority(requirement.priority),
                matched_fragment_ids=[fragment.id for fragment, _ in top],
                score=round(top[0][1], 3) if top else 0.0,
            )
        )

    total = len(requirements)
    covered = total - len(coverage_gaps)
    coverage_score = round((covered / total) * 100, 2) if total else 100.0
    selected_fragments = list(selected_by_id.values())
    target_count = min(8, len(fragments))
    supporting = _supporting_fragments(fragments, set(selected_by_id))
    if len(selected_fragments) < target_count:
        selected_fragments.extend(supporting[: max(0, target_count - len(selected_fragments))])
    if not selected_fragments:
        selected_fragments = supporting[:target_count]
    if not selected_fragments:
        selected_fragments = sorted(fragments, key=_informative_fragment_score, reverse=True)[:target_count]
    selected_fragments = sorted(
        {fragment.id: fragment for fragment in selected_fragments}.values(),
        key=_informative_fragment_score,
        reverse=True,
    )

    return MatchBundle(
        requirement_matches=requirement_matches,
        coverage_gaps=coverage_gaps,
        selected_fragments=selected_fragments,
        coverage_score=coverage_score,
        missing_skills=sorted(set(missing_skills)),
    )
