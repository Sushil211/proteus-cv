from __future__ import annotations

from dataclasses import dataclass
from urllib.parse import urlparse

import httpx

SCRAPE_NOISE_LINES = {
    "share",
    "link",
    "copy link",
    "email",
    "email a friend",
    "corporate_fare",
    "place",
    "bar_chart",
    "apply",
}


@dataclass
class ScrapeResult:
    success: bool
    extracted_text: str | None = None
    source_name: str | None = None
    error_message: str | None = None
    status: str = "failed"


class SourceAdapterScraper:
    supported_hosts = {
        "greenhouse.io": "Greenhouse",
        "lever.co": "Lever",
        "ashbyhq.com": "Ashby",
        "workable.com": "Workable",
    }

    def extract(self, source_url: str) -> ScrapeResult:
        hostname = urlparse(source_url).netloc.lower()
        source_name = None
        for host, label in self.supported_hosts.items():
            if host in hostname:
                source_name = label
                break
        if not source_name:
            source_name = hostname.replace("www.", "") or "custom"

        try:
            response = httpx.get(
                source_url,
                timeout=12.0,
                follow_redirects=True,
                headers={
                    "User-Agent": (
                        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
                        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36"
                    )
                },
            )
            response.raise_for_status()
        except Exception as exc:
            return ScrapeResult(
                success=False,
                source_name=source_name,
                error_message=f"Could not fetch job page: {exc}",
                status="needs_manual_text",
            )

        content_type = response.headers.get("content-type", "").lower()
        if "text/html" in content_type:
            extracted_text = _extract_text_from_html(response.text)
        else:
            extracted_text = response.text
        extracted_text = _clean_extracted_text(extracted_text)

        if len(extracted_text) < 120:
            return ScrapeResult(
                success=False,
                source_name=source_name,
                error_message=(
                    "The job page was fetched, but not enough readable job-description text was extracted. "
                    "Paste the raw JD text as a fallback."
                ),
                status="needs_manual_text",
            )

        return ScrapeResult(
            success=True,
            extracted_text=extracted_text,
            source_name=source_name,
            error_message=None,
            status="scraped",
        )


def get_scraper_provider() -> SourceAdapterScraper:
    return SourceAdapterScraper()


def _extract_text_from_html(html: str) -> str:
    try:
        from bs4 import BeautifulSoup
    except ImportError as exc:  # pragma: no cover - optional runtime dependency
        raise RuntimeError("HTML scraping requires the `beautifulsoup4` package to be installed.") from exc

    soup = BeautifulSoup(html, "html.parser")
    for tag in soup(["script", "style", "noscript", "svg"]):
        tag.decompose()
    containers = [
        soup.find("main"),
        soup.find("article"),
        soup.find(attrs={"class": lambda value: value and "job" in value.lower()}),
        soup.body,
    ]
    for container in containers:
        if not container:
            continue
        text = container.get_text(separator="\n", strip=True)
        if len(text) > 120:
            return text
    return soup.get_text(separator="\n", strip=True)


def _clean_extracted_text(text: str) -> str:
    cleaned_lines: list[str] = []
    for raw_line in text.splitlines():
        line = " ".join(raw_line.split()).strip()
        lowered = line.lower()
        if not line:
            continue
        if lowered in SCRAPE_NOISE_LINES:
            continue
        if cleaned_lines and line == cleaned_lines[-1]:
            continue
        cleaned_lines.append(line)

    normalized: list[str] = []
    for line in cleaned_lines:
        if normalized and _should_merge_job_lines(normalized[-1], line):
            normalized[-1] = f"{normalized[-1]} {line}"
        else:
            normalized.append(line)

    return "\n".join(normalized)


def _should_merge_job_lines(previous: str, current: str) -> bool:
    previous_stripped = previous.rstrip()
    if previous_stripped.endswith((":", ",", "(", "/")):
        return True
    if current[:1].islower():
        return True
    if len(previous_stripped.split()) >= 8 and not previous_stripped.endswith((".", "!", "?")):
        return True
    return False
