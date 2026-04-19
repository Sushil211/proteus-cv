from __future__ import annotations

from collections import OrderedDict

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from proteus_cv.db.models import JDRequirement, JobPost
from proteus_cv.domain.enums import RequirementPriority
from proteus_cv.services.text import extract_skills, normalize_text

DOMAIN_TERMS = {"fintech", "healthcare", "marketplace", "platform", "developer tools", "b2b"}
SENIORITY_TERMS = {"senior", "staff", "lead", "principal", "manager"}
ROLE_TERMS = {
    "software engineer",
    "software engineering",
    "backend",
    "frontend",
    "full stack",
    "cloud",
    "distributed systems",
    "platform",
}


def _priority_for_line(line: str) -> RequirementPriority:
    lowered = normalize_text(line)
    if any(term in lowered for term in ["preferred", "nice to have", "bonus", "plus"]):
        return RequirementPriority.NICE
    return RequirementPriority.MUST


def normalize_job_post_requirements(session: Session, job_post: JobPost) -> list[JDRequirement]:
    raw_text = job_post.extracted_text or job_post.jd_text
    if not raw_text:
        raise ValueError("No job description text is available")

    session.execute(delete(JDRequirement).where(JDRequirement.job_post_id == job_post.id))

    unique_requirements: OrderedDict[tuple[str, str], RequirementPriority] = OrderedDict()
    title_haystack = normalize_text(
        " ".join(part for part in [job_post.title, job_post.company_name, job_post.source_name] if part)
    )
    for role_term in ROLE_TERMS:
        if role_term in title_haystack:
            unique_requirements.setdefault(("role", role_term), RequirementPriority.MUST)

    for line in raw_text.splitlines():
        stripped = line.strip()
        if len(stripped) < 4:
            continue
        priority = _priority_for_line(stripped)
        for skill in extract_skills(stripped):
            unique_requirements.setdefault(("skill", skill), priority)
        lowered = normalize_text(stripped)
        for term in DOMAIN_TERMS:
            if term in lowered:
                unique_requirements.setdefault(("domain", term), priority)
        for term in SENIORITY_TERMS:
            if term in lowered:
                unique_requirements.setdefault(("seniority", term), RequirementPriority.MUST)

    requirements: list[JDRequirement] = []
    for (category, value), priority in unique_requirements.items():
        requirement = JDRequirement(
            job_post_id=job_post.id,
            user_id=job_post.user_id,
            category=category,
            value=value,
            priority=priority.value,
            evidence={"source": "rule-based"},
        )
        session.add(requirement)
        requirements.append(requirement)

    session.commit()
    return session.scalars(
        select(JDRequirement).where(JDRequirement.job_post_id == job_post.id).order_by(JDRequirement.value)
    ).all()
