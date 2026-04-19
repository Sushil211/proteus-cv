import { apiRequest } from "@/lib/api-client";
import type {
  ProfileDetailResponse,
  ProfileResponse,
  ProfileSourceUploadResponse,
} from "@/types/api";

export async function listProfiles() {
  return apiRequest<ProfileResponse[]>("/v1/profiles");
}

export async function createProfile(payload: {
  title: string;
  headline?: string;
  email?: string;
  phone?: string;
  summary?: string;
  location?: string;
  professional_links?: Record<string, string>;
  target_roles?: string[];
}) {
  return apiRequest<ProfileResponse>("/v1/profiles", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function getProfile(profileId: string) {
  return apiRequest<ProfileDetailResponse>(`/v1/profiles/${profileId}`);
}

export async function patchProfile(
  profileId: string,
  payload: Partial<{
    title: string;
    headline: string;
    email: string;
    phone: string;
    summary: string;
    location: string;
    professional_links: Record<string, string>;
    target_roles: string[];
  }>,
) {
  return apiRequest<ProfileResponse>(`/v1/profiles/${profileId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function createProfileSource(payload: {
  profile_id: string;
  source_type: "txt" | "manual" | "linkedin-json";
  raw_text: string;
  file_name?: string;
  metadata_json?: Record<string, unknown>;
}) {
  return apiRequest("/v1/profile-sources", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function uploadProfileSourceFile(payload: {
  profileId: string;
  file: File;
  normalize?: boolean;
}) {
  const formData = new FormData();
  formData.set("profile_id", payload.profileId);
  formData.set("normalize", String(payload.normalize ?? true));
  formData.set("file", payload.file);
  return apiRequest<ProfileSourceUploadResponse>("/v1/profile-sources/upload", {
    method: "POST",
    body: formData,
  });
}

export async function uploadProfilePhoto(payload: { profileId: string; file: File }) {
  const formData = new FormData();
  formData.set("file", payload.file);
  return apiRequest<ProfileResponse>(`/v1/profiles/${payload.profileId}/photo`, {
    method: "POST",
    body: formData,
  });
}

export async function normalizeProfile(profileId: string) {
  return apiRequest<{ profile_id: string; created_fragments: number; version: number }>(
    `/v1/profiles/${profileId}/normalize`,
    {
      method: "POST",
    },
  );
}
