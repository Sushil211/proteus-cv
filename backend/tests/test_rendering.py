from proteus_cv.db.models import DraftDocument, JobPost, Profile
from proteus_cv.rendering.service import render_export_html


def test_render_export_html_contains_document_title() -> None:
    profile = Profile(user_id="user", title="Ada Lovelace", headline="Backend Engineer")
    job_post = JobPost(user_id="user", fingerprint="abc", title="Senior Platform Engineer")
    draft = DraftDocument(
        tailoring_run_id="run",
        user_id="user",
        doc_type="resume",
        title="Ada Lovelace Resume",
        body_markdown="## Summary\nGrounded candidate\n\n## Selected Experience\n- Built APIs",
        structured_json={},
        citations=[],
        status="approved",
    )

    html = render_export_html(profile=profile, job_post=job_post, drafts=[draft])

    assert "Ada Lovelace Resume" in html
    assert "Senior Platform Engineer" in html

