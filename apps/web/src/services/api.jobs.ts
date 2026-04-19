import { apiRequest } from "@/lib/api-client";
import type {
  DemoSeedResponse,
  DraftDocumentResponse,
  ExportArtifactListResponse,
  ExportArtifactResponse,
  JobPostListResponse,
  JobPostResponse,
  ProviderStatusResponse,
  RuntimeStatusResponse,
  TailoringRunResponse,
  UsageResponse,
} from "@/types/api";

export async function listJobPosts() {
  return apiRequest<JobPostListResponse>("/v1/job-posts");
}

export async function getJobPost(jobPostId: string) {
  return apiRequest<JobPostResponse>(`/v1/job-posts/${jobPostId}`);
}

export async function createJobPost(payload: { source_url?: string; jd_text?: string }) {
  return apiRequest<JobPostResponse>("/v1/job-posts", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function createTailoringRun(payload: {
  profile_id: string;
  job_post_id: string;
  doc_types: ("resume" | "cover_letter")[];
  template_id?: string;
}) {
  return apiRequest<TailoringRunResponse>("/v1/tailoring-runs", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function getTailoringRun(tailoringRunId: string) {
  return apiRequest<TailoringRunResponse>(`/v1/tailoring-runs/${tailoringRunId}`);
}

export async function patchDraftDocument(
  draftId: string,
  payload: Partial<{
    title: string;
    body_markdown: string;
    structured_json: Record<string, unknown>;
    status: "draft" | "approved";
  }>,
) {
  return apiRequest<DraftDocumentResponse>(`/v1/draft-documents/${draftId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function createExport(payload: {
  tailoring_run_id: string;
  template_version?: string;
  document_types: ("resume" | "cover_letter")[];
}) {
  return apiRequest<ExportArtifactResponse>("/v1/exports", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function listExports() {
  return apiRequest<ExportArtifactListResponse>("/v1/exports");
}

export async function getExport(artifactId: string) {
  return apiRequest<ExportArtifactResponse>(`/v1/exports/${artifactId}`);
}

export async function getUsage() {
  return apiRequest<UsageResponse>("/v1/usage");
}

export async function getRuntimeStatus() {
  return apiRequest<RuntimeStatusResponse>("/v1/system/runtime-status");
}

export async function verifyProvider() {
  return apiRequest<ProviderStatusResponse>("/v1/system/provider-check", {
    method: "POST",
  });
}

export async function seedDemoWorkspace() {
  return apiRequest<DemoSeedResponse>("/v1/demo/seed", {
    method: "POST",
  });
}
