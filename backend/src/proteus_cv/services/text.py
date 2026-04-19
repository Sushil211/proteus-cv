from __future__ import annotations

import re
from collections import Counter

KNOWN_SKILLS = {
    "c",
    "c++",
    "python",
    "java",
    "javascript",
    "typescript",
    "react",
    "next.js",
    "nextjs",
    "node.js",
    "node",
    "fastapi",
    "django",
    "flask",
    "sql",
    "postgresql",
    "mysql",
    "mongodb",
    "redis",
    "aws",
    "gcp",
    "google cloud",
    "cloud",
    "azure",
    "docker",
    "kubernetes",
    "terraform",
    "graphql",
    "rest",
    "spark",
    "airflow",
    "supabase",
    "tailwind",
    "html",
    "css",
    "playwright",
    "pytest",
    "linux",
    "kernel",
    "flutter",
    "mvvm",
    "ci/cd",
    "algorithms",
    "data structures",
    "distributed systems",
    "software engineering",
    "software engineer",
    "system design",
    "api",
    "apis",
    "storage",
    "testing",
    "validation",
    "llm",
    "machine learning",
    "data engineering",
}

WORD_RE = re.compile(r"[a-zA-Z0-9\.\+\#]+")
NUMBER_RE = re.compile(r"(?<!\w)\d+(?:\.\d+)?%?(?!\w)")
EMAIL_RE = re.compile(r"\b[\w.\-+]+@[\w.\-]+\.\w+\b")
PHONE_RE = re.compile(r"(?:\+\d{1,3}[\s\-]?)?(?:\d[\s\-]?){8,}")
URL_RE = re.compile(r"https?://|www\.|github\.com|linkedin\.com", re.IGNORECASE)
MONTH_RE = re.compile(
    r"\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec|january|february|march|april|june|july|august|september|october|november|december)\b",
    re.IGNORECASE,
)
ACTION_VERBS = {
    "built",
    "developed",
    "implemented",
    "designed",
    "optimized",
    "shipped",
    "launched",
    "created",
    "debugged",
    "integrated",
    "improved",
    "automated",
    "led",
    "mentored",
    "scaled",
    "reduced",
    "enhanced",
}
SECTION_HEADINGS = {
    "education",
    "experience",
    "projects",
    "project",
    "coursework",
    "certifications",
    "certification",
    "skills",
    "summary",
}


def normalize_text(text: str) -> str:
    return re.sub(r"\s+", " ", text.strip().lower())


def tokenize(text: str) -> list[str]:
    return [token.lower() for token in WORD_RE.findall(text)]


def extract_skills(text: str) -> list[str]:
    haystack = normalize_text(text)
    skills = [skill for skill in KNOWN_SKILLS if skill in haystack]
    return sorted(set(skills))


def text_overlap_score(left: str, right: str) -> float:
    left_counts = Counter(tokenize(left))
    right_counts = Counter(tokenize(right))
    if not left_counts or not right_counts:
        return 0.0
    intersection = sum(min(left_counts[token], right_counts[token]) for token in left_counts & right_counts)
    return intersection / max(sum(right_counts.values()), 1)


def extract_numbers(text: str) -> set[str]:
    return set(NUMBER_RE.findall(text))


def clean_bullet(text: str) -> str:
    return text.strip().lstrip("-*• ").strip()


def contains_action_verb(text: str) -> bool:
    lowered = normalize_text(text)
    return any(f" {verb} " in f" {lowered} " for verb in ACTION_VERBS)


def looks_like_contact_or_link(text: str) -> bool:
    stripped = text.strip()
    lowered = normalize_text(stripped)
    if not stripped:
        return False
    if EMAIL_RE.search(stripped) or URL_RE.search(stripped):
        return True
    if PHONE_RE.search(stripped) and sum(character.isdigit() for character in stripped) >= 8:
        return True
    if lowered.startswith(("github", "linkedin", "portfolio")):
        return True
    return False


def looks_like_resume_noise(text: str) -> bool:
    lowered = normalize_text(text)
    if not lowered:
        return True
    if lowered.startswith(("last updated", "updated on", "resume", "curriculum vitae")):
        return True
    if looks_like_contact_or_link(text):
        return True
    if len(tokenize(lowered)) <= 2 and not extract_skills(lowered):
        return True
    return False


def looks_like_date_or_location_line(text: str) -> bool:
    stripped = text.strip()
    lowered = normalize_text(stripped)
    if not stripped:
        return False
    if "|" in stripped and any(piece.strip().isdigit() for piece in stripped.split("|")):
        return False
    if MONTH_RE.search(lowered):
        return True
    if re.fullmatch(r"[\d\s–\-\/]+", stripped):
        return True
    if "india" in lowered or "usa" in lowered or "remote" in lowered:
        return len(tokenize(lowered)) <= 6
    return False


def looks_like_section_heading(text: str) -> bool:
    stripped = text.strip()
    lowered = normalize_text(stripped)
    if lowered in SECTION_HEADINGS:
        return True
    if any(lowered.startswith(f"{heading}:") for heading in SECTION_HEADINGS):
        return True
    tokens = stripped.split()
    if 1 <= len(tokens) <= 4 and stripped == stripped.upper() and stripped.isalpha():
        return True
    return False


def merge_resume_lines(text: str) -> list[str]:
    merged: list[str] = []
    buffer = ""

    for raw_line in text.splitlines():
        cleaned = clean_bullet(raw_line)
        if not cleaned:
            if buffer:
                merged.append(buffer)
                buffer = ""
            continue
        if looks_like_contact_or_link(cleaned) or normalize_text(cleaned).startswith("last updated"):
            if buffer:
                merged.append(buffer)
                buffer = ""
            continue
        if looks_like_section_heading(cleaned):
            if buffer:
                merged.append(buffer)
                buffer = ""
            continue

        if not buffer:
            buffer = cleaned
            continue

        previous = buffer.rstrip()
        should_merge = (
            not looks_like_section_heading(previous)
            and (
                ("|" not in cleaned and previous.endswith((",", ":", "|", "(", "/")))
                or cleaned[:1].islower()
                or looks_like_date_or_location_line(cleaned)
                or (not previous.endswith((".", "!", "?")) and len(tokenize(previous)) >= 6)
            )
        )
        if should_merge:
            buffer = f"{previous} {cleaned}"
        else:
            merged.append(buffer)
            buffer = cleaned

    if buffer:
        merged.append(buffer)

    return [line for line in merged if line.strip()]


def first_nonempty_line(text: str) -> str | None:
    for line in text.splitlines():
        stripped = line.strip()
        if stripped:
            return stripped
    return None
