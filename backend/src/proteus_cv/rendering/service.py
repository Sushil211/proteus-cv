from __future__ import annotations

from html import escape
from pathlib import Path

from jinja2 import Environment, FileSystemLoader, select_autoescape

from proteus_cv.config import get_settings
from proteus_cv.db.models import DraftDocument, JobPost, Profile
from proteus_cv.services.draft_sanitizer import strip_fragment_annotations


def _markdown_to_html(markdown: str) -> str:
    blocks: list[str] = []
    for section in markdown.split("\n\n"):
        if section.startswith("## "):
            lines = section.splitlines()
            heading = lines[0][3:].strip()
            rest = lines[1:]
            blocks.append(f"<h2>{heading}</h2>")
            if rest:
                if all(line.startswith("- ") for line in rest):
                    items = "".join(f"<li>{escape(line[2:])}</li>" for line in rest)
                    blocks.append(f"<ul>{items}</ul>")
                else:
                    blocks.append(f"<p>{'<br/>'.join(escape(line) for line in rest)}</p>")
        else:
            lines = section.splitlines()
            if all(line.startswith("- ") for line in lines):
                items = "".join(f"<li>{escape(line[2:])}</li>" for line in lines)
                blocks.append(f"<ul>{items}</ul>")
            else:
                blocks.append(f"<p>{'<br/>'.join(escape(line) for line in lines)}</p>")
    return "\n".join(blocks)


def _get_environment() -> Environment:
    template_dir = Path(__file__).resolve().parent / "templates"
    return Environment(
        loader=FileSystemLoader(template_dir),
        autoescape=select_autoescape(["html", "xml"]),
    )


def render_export_html(
    *,
    profile: Profile,
    job_post: JobPost,
    drafts: list[DraftDocument],
) -> str:
    environment = _get_environment()
    template = environment.get_template("export.html")
    documents = [
        {
            "title": draft.title,
            "doc_type": draft.doc_type,
            "content_html": _markdown_to_html(strip_fragment_annotations(draft.body_markdown)),
        }
        for draft in drafts
    ]
    return template.render(profile=profile, job_post=job_post, documents=documents)


def render_pdf_from_html(*, artifact_id: str, html: str) -> str:
    settings = get_settings()
    output_dir = Path(settings.pdf_output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)
    html_path = output_dir / f"{artifact_id}.html"
    pdf_path = output_dir / f"{artifact_id}.pdf"
    html_path.write_text(html, encoding="utf-8")

    try:
        from playwright.sync_api import sync_playwright
    except Exception as exc:  # pragma: no cover - optional runtime path
        raise RuntimeError("Playwright is not installed. Run `playwright install chromium`.") from exc

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        page = browser.new_page()
        page.set_content(html, wait_until="networkidle")
        page.pdf(path=str(pdf_path), format="A4", print_background=True)
        browser.close()

    return str(pdf_path)
