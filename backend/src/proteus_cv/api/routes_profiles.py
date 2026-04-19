from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.responses import FileResponse, Response
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from proteus_cv.api.deps import get_current_user_id, get_db_session
from proteus_cv.api.serializers import profile_to_detail_response, profile_to_response
from proteus_cv.config import get_settings
from proteus_cv.db.models import Profile, ProfileSource
from proteus_cv.domain.schemas import (
    NormalizeProfileResponse,
    ProfileCreate,
    ProfileDetailResponse,
    ProfileResponse,
    ProfileSourceCreate,
    ProfileSourceResponse,
    ProfileSourceUploadResponse,
    ProfileUpdate,
)
from proteus_cv.services.profile_normalization import normalize_sources_to_fragments
from proteus_cv.services.profile_service import (
    add_profile_source,
    create_profile,
    get_profile_or_404,
    update_profile,
)
from proteus_cv.services.storage import read_stored_file_bytes, resolve_local_file, save_file_bytes
from proteus_cv.services.uploads import ingest_uploaded_source

router = APIRouter(tags=["profiles"])

ALLOWED_PHOTO_SUFFIXES = {".jpg", ".jpeg", ".png", ".webp"}


@router.post("/profiles", response_model=ProfileResponse, status_code=status.HTTP_201_CREATED)
def create_profile_route(
    payload: ProfileCreate,
    session: Session = Depends(get_db_session),
    user_id: str = Depends(get_current_user_id),
) -> ProfileResponse:
    return profile_to_response(create_profile(session, user_id, payload))


@router.get("/profiles", response_model=list[ProfileResponse])
def list_profiles_route(
    session: Session = Depends(get_db_session),
    user_id: str = Depends(get_current_user_id),
) -> list[ProfileResponse]:
    profiles = session.scalars(
        select(Profile).where(Profile.user_id == user_id).order_by(Profile.updated_at.desc())
    ).all()
    return [profile_to_response(profile) for profile in profiles]


@router.get("/profiles/{profile_id}", response_model=ProfileDetailResponse)
def get_profile_route(
    profile_id: str,
    session: Session = Depends(get_db_session),
    user_id: str = Depends(get_current_user_id),
) -> ProfileDetailResponse:
    from proteus_cv.db.models import Profile

    profile = session.scalar(
        select(Profile)
        .where(Profile.id == profile_id, Profile.user_id == user_id)
        .options(selectinload(Profile.sources), selectinload(Profile.fragments))
    )
    if not profile:
        raise HTTPException(status_code=404, detail="Profile not found")
    return profile_to_detail_response(profile)


@router.patch("/profiles/{profile_id}", response_model=ProfileResponse)
def update_profile_route(
    profile_id: str,
    payload: ProfileUpdate,
    session: Session = Depends(get_db_session),
    user_id: str = Depends(get_current_user_id),
) -> ProfileResponse:
    try:
        profile = get_profile_or_404(session, user_id, profile_id)
        return profile_to_response(update_profile(session, profile, payload))
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/profile-sources", response_model=ProfileSourceResponse, status_code=status.HTTP_201_CREATED)
def add_profile_source_route(
    payload: ProfileSourceCreate,
    session: Session = Depends(get_db_session),
    user_id: str = Depends(get_current_user_id),
) -> ProfileSourceResponse:
    try:
        get_profile_or_404(session, user_id, payload.profile_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return ProfileSourceResponse.model_validate(add_profile_source(session, user_id, payload))


@router.post(
    "/profile-sources/upload",
    response_model=ProfileSourceUploadResponse,
    status_code=status.HTTP_201_CREATED,
)
async def upload_profile_source_route(
    profile_id: str = Form(...),
    normalize: bool = Form(default=True),
    file: UploadFile = File(...),
    session: Session = Depends(get_db_session),
    user_id: str = Depends(get_current_user_id),
) -> ProfileSourceUploadResponse:
    try:
        profile = get_profile_or_404(session, user_id, profile_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc

    try:
        source_type, raw_text, stored_file = await ingest_uploaded_source(upload=file, user_id=user_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc

    source = add_profile_source(
        session,
        user_id,
        ProfileSourceCreate(
            profile_id=profile_id,
            source_type=source_type,
            file_name=file.filename,
            raw_text=raw_text,
            metadata_json={
                "storage_backend": stored_file.backend,
                "storage_path": stored_file.relative_path,
                "storage_bucket": stored_file.bucket_name,
                "content_type": stored_file.content_type,
                "size_bytes": stored_file.size_bytes,
            },
        ),
    )
    source.metadata_json = {
        **(source.metadata_json or {}),
        "download_url": f"/v1/profile-sources/{source.id}/download",
    }
    session.add(source)
    session.commit()
    session.refresh(source)

    normalized_response = None
    if normalize:
        created = normalize_sources_to_fragments(session, profile)
        session.refresh(profile)
        normalized_response = NormalizeProfileResponse(
            profile_id=profile.id,
            created_fragments=created,
            version=profile.version,
        )

    return ProfileSourceUploadResponse(
        source=ProfileSourceResponse.model_validate(source),
        normalized=normalized_response,
    )


@router.get("/profile-sources/{source_id}/download")
def download_profile_source_route(
    source_id: str,
    session: Session = Depends(get_db_session),
    user_id: str = Depends(get_current_user_id),
):
    source = session.scalar(
        select(ProfileSource).where(ProfileSource.id == source_id, ProfileSource.user_id == user_id)
    )
    if not source:
        raise HTTPException(status_code=404, detail="Profile source not found")
    storage_path = (source.metadata_json or {}).get("storage_path")
    storage_backend = (source.metadata_json or {}).get("storage_backend", "local")
    storage_bucket = (source.metadata_json or {}).get("storage_bucket")
    if not storage_path:
        raise HTTPException(status_code=404, detail="Stored upload file is not available")
    if storage_backend != "local":
        download_name = source.file_name or f"{source.id}.bin"
        try:
            file_bytes, content_type = read_stored_file_bytes(
                backend=storage_backend,
                relative_path=storage_path,
                bucket_name=storage_bucket,
            )
        except FileNotFoundError as exc:
            raise HTTPException(status_code=404, detail="Stored upload file is missing") from exc
        except Exception as exc:
            raise HTTPException(status_code=502, detail="Could not read stored upload file.") from exc
        return Response(
            content=file_bytes,
            media_type=content_type,
            headers={"Content-Disposition": f'attachment; filename="{download_name}"'},
        )
    file_path = resolve_local_file(storage_path)
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Stored upload file is missing")
    return FileResponse(
        file_path,
        media_type=(source.metadata_json or {}).get("content_type", "application/octet-stream"),
        filename=source.file_name or f"{source.id}.bin",
    )


@router.post("/profiles/{profile_id}/normalize", response_model=NormalizeProfileResponse)
def normalize_profile_route(
    profile_id: str,
    session: Session = Depends(get_db_session),
    user_id: str = Depends(get_current_user_id),
) -> NormalizeProfileResponse:
    try:
        profile = get_profile_or_404(session, user_id, profile_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    created = normalize_sources_to_fragments(session, profile)
    session.refresh(profile)
    return NormalizeProfileResponse(profile_id=profile.id, created_fragments=created, version=profile.version)


@router.post("/profiles/{profile_id}/photo", response_model=ProfileResponse)
async def upload_profile_photo_route(
    profile_id: str,
    file: UploadFile = File(...),
    session: Session = Depends(get_db_session),
    user_id: str = Depends(get_current_user_id),
) -> ProfileResponse:
    settings = get_settings()
    try:
        profile = get_profile_or_404(session, user_id, profile_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc

    file_name = file.filename or "profile-photo"
    suffix = Path(file_name).suffix.lower()
    if suffix not in ALLOWED_PHOTO_SUFFIXES:
        raise HTTPException(
            status_code=400,
            detail="Profile photo must be a JPG, PNG, or WEBP file.",
        )

    data = await file.read()
    max_bytes = settings.max_profile_photo_size_mb * 1024 * 1024
    if len(data) > max_bytes:
        raise HTTPException(
            status_code=400,
            detail=f"Profile photo exceeds the {settings.max_profile_photo_size_mb} MB upload limit.",
        )

    stored_file = save_file_bytes(
        namespace="profile-photos",
        user_id=user_id,
        file_name=file_name,
        data=data,
        content_type=file.content_type or "application/octet-stream",
    )

    profile.photo_metadata_json = {
        "storage_backend": stored_file.backend,
        "storage_path": stored_file.relative_path,
        "storage_bucket": stored_file.bucket_name,
        "content_type": stored_file.content_type,
        "size_bytes": stored_file.size_bytes,
        "download_url": f"/v1/profiles/{profile.id}/photo",
    }
    profile.version += 1
    session.add(profile)
    session.commit()
    session.refresh(profile)
    return profile_to_response(profile)


@router.get("/profiles/{profile_id}/photo")
def download_profile_photo_route(
    profile_id: str,
    session: Session = Depends(get_db_session),
    user_id: str = Depends(get_current_user_id),
):
    try:
        profile = get_profile_or_404(session, user_id, profile_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc

    metadata = profile.photo_metadata_json or {}
    storage_path = metadata.get("storage_path")
    storage_backend = metadata.get("storage_backend", "local")
    storage_bucket = metadata.get("storage_bucket")
    if not storage_path:
        raise HTTPException(status_code=404, detail="Profile photo not found")

    if storage_backend != "local":
        try:
            file_bytes, content_type = read_stored_file_bytes(
                backend=storage_backend,
                relative_path=storage_path,
                bucket_name=storage_bucket,
            )
        except FileNotFoundError as exc:
            raise HTTPException(status_code=404, detail="Profile photo is missing") from exc
        except Exception as exc:
            raise HTTPException(status_code=502, detail="Could not read profile photo.") from exc
        return Response(content=file_bytes, media_type=content_type)

    file_path = resolve_local_file(storage_path)
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Profile photo is missing")
    return FileResponse(
        file_path,
        media_type=metadata.get("content_type", "application/octet-stream"),
    )
