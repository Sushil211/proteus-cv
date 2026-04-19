from __future__ import annotations

import mimetypes
import re
from dataclasses import dataclass
from pathlib import Path
from uuid import uuid4

import httpx

from proteus_cv.config import get_settings


@dataclass
class StoredFile:
    backend: str
    relative_path: str
    absolute_path: str | None
    content_type: str
    size_bytes: int
    bucket_name: str | None = None


def _sanitize_file_name(file_name: str) -> str:
    safe = re.sub(r"[^a-zA-Z0-9._-]+", "-", file_name).strip("-")
    return safe or "upload.bin"


def _local_root() -> Path:
    settings = get_settings()
    root = Path(settings.local_storage_dir)
    root.mkdir(parents=True, exist_ok=True)
    return root


def _supabase_storage_configured() -> bool:
    settings = get_settings()
    return bool(settings.supabase_url and settings.supabase_service_role_key)


def storage_mode() -> str:
    settings = get_settings()
    backend = settings.storage_backend.lower()
    if backend == "local":
        return "local"
    if backend == "supabase" and _supabase_storage_configured():
        return "supabase"
    if backend == "auto" and _supabase_storage_configured():
        return "supabase"
    return "local"


def _bucket_for_namespace(namespace: str) -> str:
    settings = get_settings()
    if namespace == "uploads":
        return settings.supabase_upload_bucket
    if namespace == "profile-photos":
        return settings.supabase_upload_bucket
    if namespace == "exports":
        return settings.supabase_export_bucket
    raise ValueError(f"Unsupported storage namespace: {namespace}")


def storage_bucket_for_namespace(namespace: str) -> str:
    return _bucket_for_namespace(namespace)


def _build_relative_path(
    *,
    namespace: str,
    user_id: str,
    file_name: str,
    storage_key: str | None = None,
) -> str:
    if storage_key:
        return storage_key
    safe_name = _sanitize_file_name(file_name)
    unique_name = f"{uuid4()}-{safe_name}"
    return str(Path(namespace) / user_id / unique_name)


def _supabase_base_url() -> str:
    settings = get_settings()
    if not settings.supabase_url:
        raise RuntimeError("Supabase storage is not configured.")
    return f"{settings.supabase_url.rstrip('/')}/storage/v1"


def _supabase_headers(content_type: str | None = None) -> dict[str, str]:
    settings = get_settings()
    if not settings.supabase_service_role_key:
        raise RuntimeError("Supabase service role key is not configured.")
    headers = {
        "apikey": settings.supabase_service_role_key,
        "Authorization": f"Bearer {settings.supabase_service_role_key}",
    }
    if content_type:
        headers["Content-Type"] = content_type
    return headers


def _save_file_bytes_to_supabase(
    *,
    namespace: str,
    user_id: str,
    file_name: str,
    data: bytes,
    content_type: str,
    storage_key: str | None = None,
) -> StoredFile:
    relative_path = _build_relative_path(
        namespace=namespace,
        user_id=user_id,
        file_name=file_name,
        storage_key=storage_key,
    )
    bucket_name = _bucket_for_namespace(namespace)
    response = httpx.post(
        f"{_supabase_base_url()}/object/{bucket_name}/{relative_path}",
        headers={**_supabase_headers(content_type), "x-upsert": "true"},
        content=data,
        timeout=30.0,
    )
    response.raise_for_status()
    return StoredFile(
        backend="supabase",
        relative_path=relative_path,
        absolute_path=None,
        content_type=content_type,
        size_bytes=len(data),
        bucket_name=bucket_name,
    )


def save_file_bytes(
    *,
    namespace: str,
    user_id: str,
    file_name: str,
    data: bytes,
    content_type: str | None = None,
    storage_key: str | None = None,
) -> StoredFile:
    safe_name = _sanitize_file_name(file_name)
    guessed_content_type = (
        content_type or mimetypes.guess_type(safe_name)[0] or "application/octet-stream"
    )
    if storage_mode() == "supabase":
        return _save_file_bytes_to_supabase(
            namespace=namespace,
            user_id=user_id,
            file_name=file_name,
            data=data,
            content_type=guessed_content_type,
            storage_key=storage_key,
        )
    root = _local_root()
    relative_path = Path(
        _build_relative_path(
            namespace=namespace,
            user_id=user_id,
            file_name=file_name,
            storage_key=storage_key,
        )
    )
    absolute_path = root / relative_path
    absolute_path.parent.mkdir(parents=True, exist_ok=True)
    absolute_path.write_bytes(data)
    return StoredFile(
        backend="local",
        relative_path=str(relative_path),
        absolute_path=str(absolute_path),
        content_type=guessed_content_type,
        size_bytes=len(data),
    )


def resolve_local_file(relative_path: str) -> Path:
    return _local_root() / relative_path


def read_stored_file_bytes(
    *,
    backend: str,
    relative_path: str,
    bucket_name: str | None = None,
) -> tuple[bytes, str]:
    if backend == "local":
        file_path = resolve_local_file(relative_path)
        if not file_path.exists():
            raise FileNotFoundError(relative_path)
        content_type = mimetypes.guess_type(file_path.name)[0] or "application/octet-stream"
        return file_path.read_bytes(), content_type
    if backend == "supabase":
        if not bucket_name:
            raise FileNotFoundError("Supabase bucket is missing for stored file.")
        response = httpx.get(
            f"{_supabase_base_url()}/object/authenticated/{bucket_name}/{relative_path}",
            headers=_supabase_headers(),
            timeout=30.0,
        )
        if response.status_code == 404:
            raise FileNotFoundError(relative_path)
        response.raise_for_status()
        return response.content, response.headers.get("content-type", "application/octet-stream")
    raise FileNotFoundError(f"Unsupported storage backend: {backend}")
