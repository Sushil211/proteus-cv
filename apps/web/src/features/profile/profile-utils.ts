import type { ProfileDetailResponse, ProfileResponse } from "@/types/api";

export const PROFILE_LINK_FIELDS = [
  { key: "linkedin", label: "LinkedIn", placeholder: "https://linkedin.com/in/your-handle" },
  { key: "github", label: "GitHub", placeholder: "https://github.com/your-handle" },
  { key: "twitter", label: "Twitter / X", placeholder: "https://x.com/your-handle" },
  { key: "behance", label: "Behance", placeholder: "https://behance.net/your-handle" },
  { key: "medium", label: "Medium", placeholder: "https://medium.com/@your-handle" },
  { key: "portfolio", label: "Portfolio", placeholder: "https://yourportfolio.com" },
  { key: "other", label: "Other website", placeholder: "https://your-site.com" },
] as const;

type ProfileLike = ProfileResponse | ProfileDetailResponse | null;

export function getProfilePhotoUrl(profile: ProfileLike) {
  const downloadUrl = profile?.photo_metadata_json?.download_url;
  if (typeof downloadUrl !== "string" || !downloadUrl) {
    return null;
  }
  return downloadUrl;
}

export function getProfileInitials(profile: ProfileLike) {
  const title = profile?.title?.trim();
  if (!title) {
    return "CV";
  }
  const parts = title.split(/\s+/).slice(0, 2);
  return parts.map((part) => part[0]?.toUpperCase() ?? "").join("") || "CV";
}

export function getProfileLinkValue(profile: ProfileLike, key: string) {
  const value = profile?.professional_links?.[key];
  return typeof value === "string" ? value : "";
}
