from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import FileResponse, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from proteus_cv.api.deps import get_current_user_id, get_db_session
from proteus_cv.api.serializers import export_to_response
from proteus_cv.config import get_settings
from proteus_cv.db.models import ExportArtifact, TailoringRun
from proteus_cv.domain.schemas import ExportArtifactCreate, ExportArtifactListResponse, ExportArtifactResponse
from proteus_cv.services.storage import read_stored_file_bytes, storage_bucket_for_namespace, storage_mode
from proteus_cv.workflows.export import get_export_file_path, get_export_storage_key, run_export_pipeline
from proteus_cv.workflows.tasks import run_export_job

router = APIRouter(tags=["exports"])


def _export_download_filename(artifact: ExportArtifact) -> str:
    doc_type = artifact.document_types[0] if artifact.document_types else "document"
    return f"{doc_type.replace('_', '-')}-{artifact.id[:8]}.pdf"


@router.get("/exports", response_model=ExportArtifactListResponse)
def list_exports_route(
    session: Session = Depends(get_db_session),
    user_id: str = Depends(get_current_user_id),
) -> ExportArtifactListResponse:
    items = session.scalars(
        select(ExportArtifact)
        .where(ExportArtifact.user_id == user_id)
        .order_by(ExportArtifact.created_at.desc())
    ).all()
    return ExportArtifactListResponse(items=[export_to_response(item) for item in items])


@router.post("/exports", response_model=ExportArtifactResponse, status_code=status.HTTP_201_CREATED)
def create_export_route(
    payload: ExportArtifactCreate,
    session: Session = Depends(get_db_session),
    user_id: str = Depends(get_current_user_id),
) -> ExportArtifactResponse:
    settings = get_settings()
    run = session.scalar(
        select(TailoringRun).where(
            TailoringRun.id == payload.tailoring_run_id, TailoringRun.user_id == user_id
        )
    )
    if not run:
        raise HTTPException(status_code=404, detail="Tailoring run not found")
    artifact = ExportArtifact(
        tailoring_run_id=payload.tailoring_run_id,
        user_id=user_id,
        template_version=payload.template_version,
        document_types=[doc_type.value for doc_type in payload.document_types],
    )
    session.add(artifact)
    session.commit()
    session.refresh(artifact)

    if settings.allow_inline_jobs:
        artifact = run_export_pipeline(session, artifact)
    else:
        run_export_job.send(artifact.id)

    return export_to_response(artifact)


@router.get("/exports/{artifact_id}", response_model=ExportArtifactResponse)
def get_export_route(
    artifact_id: str,
    session: Session = Depends(get_db_session),
    user_id: str = Depends(get_current_user_id),
) -> ExportArtifactResponse:
    artifact = session.scalar(
        select(ExportArtifact).where(ExportArtifact.id == artifact_id, ExportArtifact.user_id == user_id)
    )
    if not artifact:
        raise HTTPException(status_code=404, detail="Export artifact not found")
    return export_to_response(artifact)


@router.get("/exports/{artifact_id}/download")
def download_export_route(
    artifact_id: str,
    session: Session = Depends(get_db_session),
    user_id: str = Depends(get_current_user_id),
):
    artifact = session.scalar(
        select(ExportArtifact).where(ExportArtifact.id == artifact_id, ExportArtifact.user_id == user_id)
    )
    if not artifact:
        raise HTTPException(status_code=404, detail="Export artifact not found")
    file_path = get_export_file_path(artifact.id)
    if not file_path.exists():
        if storage_mode() != "supabase":
            raise HTTPException(status_code=404, detail="PDF file not available")
        try:
            file_bytes, content_type = read_stored_file_bytes(
                backend="supabase",
                relative_path=get_export_storage_key(user_id, artifact.id),
                bucket_name=storage_bucket_for_namespace("exports"),
            )
        except FileNotFoundError:
            raise HTTPException(status_code=404, detail="PDF file not available") from None
        except Exception as exc:
            raise HTTPException(status_code=502, detail="Could not download export artifact.") from exc
        return Response(
            content=file_bytes,
            media_type=content_type,
            headers={
                "Content-Disposition": f'attachment; filename="{_export_download_filename(artifact)}"'
            },
        )
    return FileResponse(
        file_path,
        media_type="application/pdf",
        filename=_export_download_filename(artifact),
    )
