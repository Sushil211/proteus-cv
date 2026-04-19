from __future__ import annotations

import dramatiq
from dramatiq.brokers.redis import RedisBroker
from dramatiq.brokers.stub import StubBroker

from proteus_cv.config import get_settings
from proteus_cv.db.session import SessionLocal
from proteus_cv.db.models import ExportArtifact, TailoringRun
from proteus_cv.workflows.export import run_export_pipeline
from proteus_cv.workflows.tailoring import run_tailoring_pipeline

settings = get_settings()

try:
    broker = RedisBroker(url=settings.redis_url)
except Exception:  # pragma: no cover - fallback only
    broker = StubBroker()

dramatiq.set_broker(broker)


@dramatiq.actor
def run_tailoring_job(tailoring_run_id: str) -> None:
    with SessionLocal() as session:
        tailoring_run = session.get(TailoringRun, tailoring_run_id)
        if tailoring_run:
            run_tailoring_pipeline(session, tailoring_run)


@dramatiq.actor
def run_export_job(export_artifact_id: str) -> None:
    with SessionLocal() as session:
        artifact = session.get(ExportArtifact, export_artifact_id)
        if artifact:
            run_export_pipeline(session, artifact)

