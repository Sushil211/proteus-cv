export type SourceType = "pdf" | "docx" | "txt" | "linkedin-json" | "manual";
export type DocumentType = "resume" | "cover_letter";
export type DraftStatus = "draft" | "approved";
export type TailoringRunStatus =
  | "queued"
  | "extracting_jd"
  | "normalizing_jd"
  | "matching_evidence"
  | "generating_drafts"
  | "validating"
  | "review_ready"
  | "failed";
export type ExportArtifactStatus = "queued" | "rendering" | "completed" | "failed";

export interface ProfileResponse {
  id: string;
  title: string;
  headline: string | null;
  email: string | null;
  phone: string | null;
  summary: string | null;
  location: string | null;
  professional_links: Record<string, string>;
  photo_metadata_json: Record<string, unknown>;
  target_roles: string[];
  version: number;
  created_at: string;
  updated_at: string;
}

export interface ProfileSourceResponse {
  id: string;
  profile_id: string;
  source_type: SourceType;
  file_name: string | null;
  raw_text: string;
  metadata_json: Record<string, unknown>;
  created_at: string;
}

export interface ProfileSourceUploadResponse {
  source: ProfileSourceResponse;
  normalized: {
    profile_id: string;
    created_fragments: number;
    version: number;
  } | null;
}

export interface ProfileFragmentResponse {
  id: string;
  profile_id: string;
  fragment_type: string;
  title: string | null;
  organization: string | null;
  content: string;
  normalized_text: string;
  skills: string[];
  provenance: Record<string, unknown>;
  metadata_json: Record<string, unknown>;
  created_at: string;
}

export interface ProfileDetailResponse extends ProfileResponse {
  sources: ProfileSourceResponse[];
  fragments: ProfileFragmentResponse[];
}

export interface JobPostResponse {
  id: string;
  source_url: string | null;
  source_name: string | null;
  jd_text: string | null;
  extracted_text: string | null;
  title: string | null;
  company_name: string | null;
  fingerprint: string;
  metadata_json: Record<string, unknown>;
  created_at: string;
}

export interface JobPostListResponse {
  items: JobPostResponse[];
}

export interface RequirementMatch {
  requirement: string;
  priority: "must" | "nice";
  matched_fragment_ids: string[];
  score: number;
}

export interface CoverageGap {
  requirement: string;
  priority: "must" | "nice";
  reason: string;
}

export interface ValidationFinding {
  severity: "info" | "warning" | "error";
  message: string;
  fragment_ids: string[];
}

export interface DraftCitation {
  fragment_id: string;
  rationale: string;
}

export interface DraftDocumentResponse {
  id: string;
  tailoring_run_id: string;
  doc_type: DocumentType;
  title: string;
  body_markdown: string;
  structured_json: Record<string, unknown>;
  citations: DraftCitation[];
  status: DraftStatus;
  created_at: string;
  updated_at: string;
}

export interface TailoringRunResponse {
  id: string;
  profile_id: string;
  job_post_id: string;
  template_id: string;
  status: TailoringRunStatus;
  progress_percentage: number;
  coverage_score: number | null;
  missing_skills: string[];
  evidence_pack: Record<string, unknown>;
  requirement_matches: RequirementMatch[];
  coverage_gaps: CoverageGap[];
  validation_findings: ValidationFinding[];
  draft_documents: DraftDocumentResponse[];
  created_at: string;
  updated_at: string;
  error_message: string | null;
}

export interface ExportArtifactResponse {
  id: string;
  tailoring_run_id: string;
  status: ExportArtifactStatus;
  template_version: string;
  document_types: DocumentType[];
  html_content: string | null;
  download_url: string | null;
  error_message: string | null;
  created_at: string;
  updated_at: string;
}

export interface ExportArtifactListResponse {
  items: ExportArtifactResponse[];
}

export interface UsageResponse {
  remaining_credits: number;
  consumed_today: number;
  lifetime_generated: number;
  billing_state: string;
}

export interface ProviderStatusResponse {
  provider: string;
  model: string;
  fallback_provider: string;
  configured: boolean;
  reachable: boolean;
  message: string;
}

export interface RuntimeStatusResponse {
  auth_mode: string;
  provider: string;
  fallback_provider: string;
  storage_mode: string;
  supabase_configured: boolean;
  upload_limit_mb: number;
}

export interface DemoSeedResponse {
  profile_id: string;
  job_post_id: string;
  tailoring_run_id: string | null;
}
