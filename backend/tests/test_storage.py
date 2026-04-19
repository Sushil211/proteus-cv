from pathlib import Path

from proteus_cv.config import get_settings
from proteus_cv.services.storage import read_stored_file_bytes, save_file_bytes, storage_mode


def test_local_storage_round_trip(tmp_path, monkeypatch) -> None:
    monkeypatch.setenv("PROTEUS_STORAGE_BACKEND", "local")
    monkeypatch.setenv("PROTEUS_LOCAL_STORAGE_DIR", str(tmp_path))
    get_settings.cache_clear()

    stored = save_file_bytes(
        namespace="uploads",
        user_id="user-123",
        file_name="Resume.txt",
        data=b"grounded evidence",
        content_type="text/plain",
        storage_key="uploads/user-123/resume.txt",
    )

    assert stored.backend == "local"
    assert stored.absolute_path == str(Path(tmp_path) / "uploads/user-123/resume.txt")
    assert Path(stored.absolute_path).exists()

    file_bytes, content_type = read_stored_file_bytes(
        backend="local",
        relative_path=stored.relative_path,
    )

    assert file_bytes == b"grounded evidence"
    assert content_type == "text/plain"
    get_settings.cache_clear()


def test_storage_mode_prefers_supabase_when_configured(monkeypatch) -> None:
    monkeypatch.setenv("PROTEUS_STORAGE_BACKEND", "auto")
    monkeypatch.setenv("SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", "service-role-key")
    get_settings.cache_clear()

    assert storage_mode() == "supabase"
    get_settings.cache_clear()
