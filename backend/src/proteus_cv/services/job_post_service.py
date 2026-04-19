from __future__ import annotations

from hashlib import sha256
from urllib.parse import urlparse

from sqlalchemy import select
from sqlalchemy.orm import Session

from proteus_cv.db.models import JobPost
from proteus_cv.domain.schemas import JobPostCreate
from proteus_cv.providers.scraper import get_scraper_provider
from proteus_cv.services.text import first_nonempty_line

SUPPORTED_SOURCES = {
    "greenhouse.io": "Greenhouse",
    "lever.co": "Lever",
    "ashbyhq.com": "Ashby",
    "workable.com": "Workable",
}


def detect_source_name(url: str | None) -> str | None:
    if not url:
        return None
    hostname = urlparse(url).netloc.lower()
    for domain, label in SUPPORTED_SOURCES.items():
        if domain in hostname:
            return label
    if hostname:
        return hostname.replace("www.", "")
    return None


def build_fingerprint(source_url: str | None, jd_text: str | None) -> str:
    payload = f"{source_url or ''}|{jd_text or ''}"
    return sha256(payload.encode("utf-8")).hexdigest()


def create_job_post(session: Session, user_id: str, payload: JobPostCreate) -> JobPost:
    scraped_text = None
    source_name = detect_source_name(payload.source_url)
    metadata_json: dict = {}

    if payload.source_url and not payload.jd_text:
        scrape_result = get_scraper_provider().extract(payload.source_url)
        source_name = scrape_result.source_name or source_name
        metadata_json["intake_status"] = scrape_result.status
        if scrape_result.success:
            scraped_text = scrape_result.extracted_text
        else:
            metadata_json["scrape_error"] = scrape_result.error_message
    elif payload.source_url and payload.jd_text:
        metadata_json["intake_status"] = "manual_text_preferred"
        metadata_json["source_hint"] = "URL was provided, but pasted JD text was used as the source of truth."
    else:
        metadata_json["intake_status"] = "manual_text"

    resolved_text = payload.jd_text or scraped_text
    fingerprint = build_fingerprint(payload.source_url, resolved_text)
    title_guess = first_nonempty_line(resolved_text or "")
    job_post = JobPost(
        user_id=user_id,
        source_url=payload.source_url,
        jd_text=payload.jd_text,
        extracted_text=resolved_text,
        source_name=source_name,
        title=title_guess[:255] if title_guess else None,
        fingerprint=fingerprint,
        metadata_json=metadata_json,
    )
    session.add(job_post)
    session.commit()
    session.refresh(job_post)
    return job_post


def get_job_post_or_404(session: Session, user_id: str, job_post_id: str) -> JobPost:
    job_post = session.scalar(
        select(JobPost).where(JobPost.id == job_post_id, JobPost.user_id == user_id)
    )
    if not job_post:
        raise ValueError("Job post not found")
    return job_post
