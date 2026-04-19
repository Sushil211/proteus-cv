from __future__ import annotations

from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from proteus_cv.config import get_settings
from proteus_cv.db.models import DraftDocument, ExportArtifact, JobPost, Profile, TailoringRun
from proteus_cv.domain.enums import DraftStatus, ExportArtifactStatus, UsageEventType
from proteus_cv.rendering.service import render_export_html, render_pdf_from_html
from proteus_cv.services.storage import save_file_bytes, storage_mode
from proteus_cv.services.usage import record_usage


def run_export_pipeline(session: Session, artifact: ExportArtifact) -> ExportArtifact:
    artifact.status = ExportArtifactStatus.RENDERING.value
    session.add(artifact)
    session.commit()
    session.refresh(artifact)

    run = session.get(TailoringRun, artifact.tailoring_run_id)
    profile = session.get(Profile, run.profile_id) if run else None
    job_post = session.get(JobPost, run.job_post_id) if run else None
    drafts = session.scalars(
        select(DraftDocument).where(
            DraftDocument.tailoring_run_id == artifact.tailoring_run_id,
            DraftDocument.doc_type.in_(artifact.document_types),
        )
    ).all()

    if not run or not profile or not job_post or not drafts:
        artifact.status = ExportArtifactStatus.FAILED.value
        artifact.error_message = "Missing draft data for export."
        session.add(artifact)
        session.commit()
        return artifact

    approved_drafts = [draft for draft in drafts if draft.status == DraftStatus.APPROVED.value]
    export_drafts = approved_drafts or drafts

    try:
        artifact.html_content = render_export_html(
            profile=profile,
            job_post=job_post,
            drafts=export_drafts,
        )
        pdf_path = Path(render_pdf_from_html(artifact_id=artifact.id, html=artifact.html_content))
        if storage_mode() == "supabase":
            save_file_bytes(
                namespace="exports",
                user_id=artifact.user_id,
                file_name=f"{artifact.id}.pdf",
                data=pdf_path.read_bytes(),
                content_type="application/pdf",
                storage_key=get_export_storage_key(artifact.user_id, artifact.id),
            )
        artifact.download_url = f"/v1/exports/{artifact.id}/download"
        artifact.status = ExportArtifactStatus.COMPLETED.value
        artifact.error_message = None
        session.add(artifact)
        session.commit()
        session.refresh(artifact)
        record_usage(
            session,
            user_id=artifact.user_id,
            event_type=UsageEventType.EXPORT_CREATED,
            reference_id=artifact.id,
        )
        return artifact
    except Exception as exc:
        artifact.status = ExportArtifactStatus.FAILED.value
        artifact.error_message = str(exc)
        session.add(artifact)
        session.commit()
        session.refresh(artifact)
        return artifact


def get_export_file_path(artifact_id: str) -> Path:
    settings = get_settings()
    return Path(settings.pdf_output_dir) / f"{artifact_id}.pdf"


def get_export_storage_key(user_id: str, artifact_id: str) -> str:
    return f"exports/{user_id}/{artifact_id}.pdf"
