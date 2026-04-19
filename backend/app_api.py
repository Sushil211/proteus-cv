from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from proteus_cv.api.routes_exports import router as exports_router
from proteus_cv.api.routes_job_posts import router as job_posts_router
from proteus_cv.api.routes_profiles import router as profiles_router
from proteus_cv.api.routes_system import router as system_router
from proteus_cv.api.routes_tailoring import router as tailoring_router
from proteus_cv.api.routes_usage import router as usage_router
from proteus_cv.config import get_settings
from proteus_cv.db.base import Base
from proteus_cv.db.migrations import ensure_runtime_schema
from proteus_cv.db.session import engine
from proteus_cv.observability.logging import configure_logging


def create_app() -> FastAPI:
    settings = get_settings()
    configure_logging()
    app = FastAPI(title=settings.app_name, version="0.1.0")
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.api_cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.on_event("startup")
    def on_startup() -> None:
        Base.metadata.create_all(bind=engine)
        ensure_runtime_schema(engine)

    @app.get("/health")
    def healthcheck() -> dict[str, str]:
        return {"status": "ok"}

    app.include_router(profiles_router, prefix=settings.api_v1_prefix)
    app.include_router(job_posts_router, prefix=settings.api_v1_prefix)
    app.include_router(tailoring_router, prefix=settings.api_v1_prefix)
    app.include_router(exports_router, prefix=settings.api_v1_prefix)
    app.include_router(usage_router, prefix=settings.api_v1_prefix)
    app.include_router(system_router, prefix=settings.api_v1_prefix)
    return app


app = create_app()
