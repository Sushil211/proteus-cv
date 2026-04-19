from enum import Enum


class SourceType(str, Enum):
    PDF = "pdf"
    DOCX = "docx"
    TXT = "txt"
    LINKEDIN_JSON = "linkedin-json"
    MANUAL = "manual"


class FragmentType(str, Enum):
    SUMMARY = "summary"
    EXPERIENCE = "experience"
    PROJECT = "project"
    SKILL = "skill"
    CERTIFICATION = "certification"
    EDUCATION = "education"


class RequirementPriority(str, Enum):
    MUST = "must"
    NICE = "nice"


class DocumentType(str, Enum):
    RESUME = "resume"
    COVER_LETTER = "cover_letter"


class TailoringRunStatus(str, Enum):
    QUEUED = "queued"
    EXTRACTING_JD = "extracting_jd"
    NORMALIZING_JD = "normalizing_jd"
    MATCHING_EVIDENCE = "matching_evidence"
    GENERATING_DRAFTS = "generating_drafts"
    VALIDATING = "validating"
    REVIEW_READY = "review_ready"
    FAILED = "failed"


class ExportArtifactStatus(str, Enum):
    QUEUED = "queued"
    RENDERING = "rendering"
    COMPLETED = "completed"
    FAILED = "failed"


class ValidationSeverity(str, Enum):
    INFO = "info"
    WARNING = "warning"
    ERROR = "error"


class DraftStatus(str, Enum):
    DRAFT = "draft"
    APPROVED = "approved"


class UsageEventType(str, Enum):
    PROFILE_NORMALIZED = "profile_normalized"
    TAILORING_RUN = "tailoring_run"
    EXPORT_CREATED = "export_created"
    CREDIT_GRANTED = "credit_granted"
    CREDIT_CONSUMED = "credit_consumed"

