from __future__ import annotations

from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field

from proteus_cv.domain.enums import (
    DocumentType,
    DraftStatus,
    ExportArtifactStatus,
    FragmentType,
    RequirementPriority,
    SourceType,
    TailoringRunStatus,
    ValidationSeverity,
)


class APIModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class ProfileCreate(APIModel):
    title: str
    headline: str | None = None
    email: str | None = None
    phone: str | None = None
    summary: str | None = None
    location: str | None = None
    professional_links: dict[str, str] = Field(default_factory=dict)
    target_roles: list[str] = Field(default_factory=list)


class ProfileUpdate(APIModel):
    title: str | None = None
    headline: str | None = None
    email: str | None = None
    phone: str | None = None
    summary: str | None = None
    location: str | None = None
    professional_links: dict[str, str] | None = None
    target_roles: list[str] | None = None


class ProfileResponse(ProfileCreate):
    id: str
    photo_metadata_json: dict[str, Any] = Field(default_factory=dict)
    version: int
    created_at: datetime
    updated_at: datetime


class ProfileSourceCreate(APIModel):
    profile_id: str
    source_type: SourceType
    file_name: str | None = None
    raw_text: str
    metadata_json: dict[str, Any] = Field(default_factory=dict)


class ProfileSourceResponse(ProfileSourceCreate):
    id: str
    created_at: datetime


class ProfileSourceUploadResponse(APIModel):
    source: ProfileSourceResponse
    normalized: NormalizeProfileResponse | None = None


class EvidenceItem(APIModel):
    id: str
    fragment_type: FragmentType
    title: str | None = None
    organization: str | None = None
    content: str
    skills: list[str] = Field(default_factory=list)
    provenance: dict[str, Any] = Field(default_factory=dict)


class ProfileFragmentResponse(APIModel):
    id: str
    profile_id: str
    fragment_type: FragmentType
    title: str | None = None
    organization: str | None = None
    content: str
    normalized_text: str
    skills: list[str] = Field(default_factory=list)
    provenance: dict[str, Any] = Field(default_factory=dict)
    metadata_json: dict[str, Any] = Field(default_factory=dict)
    created_at: datetime


class ProfileDetailResponse(ProfileResponse):
    sources: list[ProfileSourceResponse] = Field(default_factory=list)
    fragments: list[ProfileFragmentResponse] = Field(default_factory=list)


class NormalizeProfileResponse(APIModel):
    profile_id: str
    created_fragments: int
    version: int


class JobPostCreate(APIModel):
    source_url: str | None = None
    jd_text: str | None = None


class JobPostResponse(APIModel):
    id: str
    source_url: str | None = None
    source_name: str | None = None
    jd_text: str | None = None
    extracted_text: str | None = None
    title: str | None = None
    company_name: str | None = None
    fingerprint: str
    metadata_json: dict[str, Any] = Field(default_factory=dict)
    created_at: datetime


class JobPostListResponse(APIModel):
    items: list[JobPostResponse] = Field(default_factory=list)


class RequirementMatch(APIModel):
    requirement: str
    priority: RequirementPriority
    matched_fragment_ids: list[str] = Field(default_factory=list)
    score: float


class CoverageGap(APIModel):
    requirement: str
    priority: RequirementPriority
    reason: str


class ValidationFinding(APIModel):
    severity: ValidationSeverity
    message: str
    fragment_ids: list[str] = Field(default_factory=list)


class TailoringRunCreate(APIModel):
    profile_id: str
    job_post_id: str
    doc_types: list[DocumentType] = Field(default_factory=lambda: [DocumentType.RESUME])
    template_id: str = "default"


class DraftCitation(APIModel):
    fragment_id: str
    rationale: str


class TailoredResumeDraft(APIModel):
    id: str
    title: str
    body_markdown: str
    structured_json: dict[str, Any] = Field(default_factory=dict)
    citations: list[DraftCitation] = Field(default_factory=list)
    status: DraftStatus


class CoverLetterDraft(TailoredResumeDraft):
    pass


class TailoringRunResponse(APIModel):
    id: str
    profile_id: str
    job_post_id: str
    template_id: str
    status: TailoringRunStatus
    progress_percentage: int
    coverage_score: float | None = None
    missing_skills: list[str] = Field(default_factory=list)
    evidence_pack: dict[str, Any] = Field(default_factory=dict)
    requirement_matches: list[RequirementMatch] = Field(default_factory=list)
    coverage_gaps: list[CoverageGap] = Field(default_factory=list)
    validation_findings: list[ValidationFinding] = Field(default_factory=list)
    draft_documents: list["DraftDocumentResponse"] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime
    error_message: str | None = None


class DraftDocumentUpdate(APIModel):
    title: str | None = None
    body_markdown: str | None = None
    structured_json: dict[str, Any] | None = None
    status: DraftStatus | None = None


class DraftDocumentResponse(APIModel):
    id: str
    tailoring_run_id: str
    doc_type: DocumentType
    title: str
    body_markdown: str
    structured_json: dict[str, Any] = Field(default_factory=dict)
    citations: list[DraftCitation] = Field(default_factory=list)
    status: DraftStatus
    created_at: datetime
    updated_at: datetime


class ExportArtifactCreate(APIModel):
    tailoring_run_id: str
    template_version: str = "resume-v1"
    document_types: list[DocumentType] = Field(default_factory=lambda: [DocumentType.RESUME])


class ExportArtifactResponse(APIModel):
    id: str
    tailoring_run_id: str
    status: ExportArtifactStatus
    template_version: str
    document_types: list[DocumentType] = Field(default_factory=list)
    html_content: str | None = None
    download_url: str | None = None
    error_message: str | None = None
    created_at: datetime
    updated_at: datetime


class ExportArtifactListResponse(APIModel):
    items: list[ExportArtifactResponse] = Field(default_factory=list)


class UsageResponse(APIModel):
    remaining_credits: int
    consumed_today: int
    lifetime_generated: int
    billing_state: str


class ProviderStatusResponse(APIModel):
    provider: str
    model: str
    fallback_provider: str
    configured: bool
    reachable: bool
    message: str


class RuntimeStatusResponse(APIModel):
    auth_mode: str
    provider: str
    fallback_provider: str
    storage_mode: str
    supabase_configured: bool
    upload_limit_mb: int


class DemoSeedResponse(APIModel):
    profile_id: str
    job_post_id: str
    tailoring_run_id: str | None = None


TailoringRunResponse.model_rebuild()
