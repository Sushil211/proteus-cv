from __future__ import annotations

import io
import zipfile
from pathlib import Path
from xml.etree import ElementTree

from fastapi import UploadFile

from proteus_cv.config import get_settings
from proteus_cv.domain.enums import SourceType
from proteus_cv.services.storage import StoredFile, save_file_bytes


def detect_source_type(file_name: str) -> SourceType:
    suffix = Path(file_name.lower()).suffix
    if suffix == ".pdf":
        return SourceType.PDF
    if suffix == ".docx":
        return SourceType.DOCX
    if suffix == ".txt":
        return SourceType.TXT
    raise ValueError("Only PDF, DOCX, and TXT uploads are supported.")


def extract_text_from_txt(data: bytes) -> str:
    return data.decode("utf-8", errors="ignore")


def extract_text_from_docx(data: bytes) -> str:
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        document_xml = archive.read("word/document.xml")
    root = ElementTree.fromstring(document_xml)
    namespace = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
    lines: list[str] = []
    for paragraph in root.findall(".//w:p", namespace):
        runs = [node.text or "" for node in paragraph.findall(".//w:t", namespace)]
        text = "".join(runs).strip()
        if text:
            lines.append(text)
    return "\n".join(lines)


def extract_text_from_pdf(data: bytes) -> str:
    try:
        from pypdf import PdfReader
    except ImportError as exc:  # pragma: no cover - optional runtime dependency
        raise RuntimeError("PDF upload requires the `pypdf` package to be installed.") from exc

    reader = PdfReader(io.BytesIO(data))
    extracted = [page.extract_text() or "" for page in reader.pages]
    return "\n".join(text.strip() for text in extracted if text.strip())


def extract_text_for_source_type(source_type: SourceType, data: bytes) -> str:
    if source_type == SourceType.TXT:
        return extract_text_from_txt(data)
    if source_type == SourceType.DOCX:
        return extract_text_from_docx(data)
    if source_type == SourceType.PDF:
        return extract_text_from_pdf(data)
    raise ValueError(f"Unsupported source type: {source_type.value}")


async def ingest_uploaded_source(
    *,
    upload: UploadFile,
    user_id: str,
) -> tuple[SourceType, str, StoredFile]:
    settings = get_settings()
    data = await upload.read()
    max_bytes = settings.max_upload_size_mb * 1024 * 1024
    if len(data) > max_bytes:
        raise ValueError(f"File exceeds the {settings.max_upload_size_mb} MB upload limit.")
    source_type = detect_source_type(upload.filename or "upload.bin")
    text = extract_text_for_source_type(source_type, data).strip()
    if not text:
        raise ValueError("Could not extract any text from the uploaded file.")
    stored_file = save_file_bytes(
        namespace="uploads",
        user_id=user_id,
        file_name=upload.filename or "upload.bin",
        data=data,
        content_type=upload.content_type,
    )
    return source_type, text, stored_file

