"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { AppTopBar } from "@/components/app-topbar";
import { AnimatedBackdrop } from "@/components/animated-backdrop";
import { LiveTypeText } from "@/components/live-type-text";
import { Spinner } from "@/components/spinner";
import { useToast } from "@/components/toast-provider";
import {
  PROFILE_LINK_FIELDS,
  getProfileLinkValue,
  getProfilePhotoUrl,
} from "@/features/profile/profile-utils";
import { useProtectedAssetUrl } from "@/hooks/use-protected-asset-url";
import { API_BASE_URL } from "@/lib/constants";
import { getAccessToken } from "@/lib/supabase";
import {
  createProfile,
  getProfile,
  listProfiles,
  patchProfile,
  uploadProfilePhoto,
  uploadProfileSourceFile,
} from "@/services/api.profiles";
import type { ProfileDetailResponse, ProfileResponse, ProfileSourceResponse } from "@/types/api";

type ProfileFormState = {
  title: string;
  headline: string;
  email: string;
  phone: string;
  location: string;
  summary: string;
  targetRoles: string;
  professionalLinks: Record<string, string>;
};

const PHOTO_SIZE_LIMIT_BYTES = 2 * 1024 * 1024;

function emptyLinkState() {
  return Object.fromEntries(PROFILE_LINK_FIELDS.map((field) => [field.key, ""])) as Record<
    string,
    string
  >;
}

function emptyForm(): ProfileFormState {
  return {
    title: "",
    headline: "",
    email: "",
    phone: "",
    location: "",
    summary: "",
    targetRoles: "",
    professionalLinks: emptyLinkState(),
  };
}

function mergeProfiles(current: ProfileResponse[], incoming: ProfileResponse) {
  return [incoming, ...current.filter((profile) => profile.id !== incoming.id)];
}

function sourceDownloadUrl(source: ProfileSourceResponse) {
  const downloadUrl = source.metadata_json?.download_url;
  return typeof downloadUrl === "string" ? downloadUrl : null;
}

export function ProfileWorkspace() {
  const { pushToast } = useToast();
  const searchParams = useSearchParams();
  const requestedProfileId = searchParams.get("profileId");

  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const cvInputRef = useRef<HTMLInputElement | null>(null);

  const [profiles, setProfiles] = useState<ProfileResponse[]>([]);
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(null);
  const [selectedProfile, setSelectedProfile] = useState<ProfileDetailResponse | null>(null);
  const [form, setForm] = useState<ProfileFormState>(emptyForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadingCv, setUploadingCv] = useState(false);

  const populateForm = useCallback((profile: ProfileDetailResponse | null) => {
    if (!profile) {
      setForm(emptyForm());
      return;
    }
    setForm({
      title: profile.title,
      headline: profile.headline ?? "",
      email: profile.email ?? "",
      phone: profile.phone ?? "",
      location: profile.location ?? "",
      summary: profile.summary ?? "",
      targetRoles: profile.target_roles.join(", "),
      professionalLinks: Object.fromEntries(
        PROFILE_LINK_FIELDS.map((field) => [field.key, getProfileLinkValue(profile, field.key)]),
      ),
    });
  }, []);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    try {
      const profileList = await listProfiles();
      setProfiles(profileList);

      const nextProfileId =
        (requestedProfileId && profileList.some((profile) => profile.id === requestedProfileId)
          ? requestedProfileId
          : null) ??
        profileList[0]?.id ??
        null;

      setSelectedProfileId(nextProfileId);
      if (!nextProfileId) {
        setSelectedProfile(null);
        populateForm(null);
        return;
      }

      const detail = await getProfile(nextProfileId);
      setSelectedProfile(detail);
      populateForm(detail);
    } catch (error) {
      pushToast(
        error instanceof Error ? error.message : "Failed to load the candidate profile.",
        "error",
      );
    } finally {
      setLoading(false);
    }
  }, [populateForm, pushToast, requestedProfileId]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  async function refreshProfile(profileId: string) {
    const detail = await getProfile(profileId);
    setSelectedProfile(detail);
    setSelectedProfileId(detail.id);
    setProfiles((current) => mergeProfiles(current, detail));
    populateForm(detail);
    return detail;
  }

  async function handleProfileSelection(profileId: string) {
    setSelectedProfileId(profileId || null);
    if (!profileId) {
      setSelectedProfile(null);
      populateForm(null);
      return;
    }
    try {
      const detail = await getProfile(profileId);
      setSelectedProfile(detail);
      populateForm(detail);
    } catch (error) {
      pushToast(
        error instanceof Error ? error.message : "Failed to load this profile.",
        "error",
      );
    }
  }

  async function handleSave() {
    if (!form.title.trim()) {
      pushToast("Candidate name is required.", "error");
      return;
    }

    const professionalLinks = Object.fromEntries(
      Object.entries(form.professionalLinks)
        .map(([key, value]) => [key, value.trim()])
        .filter(([, value]) => value),
    );

    const payload = {
      title: form.title.trim(),
      headline: form.headline.trim() || undefined,
      email: form.email.trim() || undefined,
      phone: form.phone.trim() || undefined,
      summary: form.summary.trim() || undefined,
      location: form.location.trim() || undefined,
      professional_links: professionalLinks,
      target_roles: form.targetRoles
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean),
    };

    setSaving(true);
    try {
      if (selectedProfileId) {
        await patchProfile(selectedProfileId, payload);
        await refreshProfile(selectedProfileId);
        pushToast("Candidate profile updated.", "success");
      } else {
        const created = await createProfile(payload);
        await refreshProfile(created.id);
        pushToast("Candidate profile created.", "success");
      }
    } catch (error) {
      pushToast(
        error instanceof Error ? error.message : "Could not save the candidate profile.",
        "error",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handlePhotoUpload(file: File) {
    if (!selectedProfileId) {
      pushToast("Create the candidate profile before uploading a photo.", "error");
      return;
    }
    if (file.size > PHOTO_SIZE_LIMIT_BYTES) {
      pushToast("Profile photo must be 2 MB or smaller.", "error");
      return;
    }

    setUploadingPhoto(true);
    try {
      await uploadProfilePhoto({ profileId: selectedProfileId, file });
      await refreshProfile(selectedProfileId);
      pushToast("Profile photo updated.", "success");
    } catch (error) {
      pushToast(
        error instanceof Error ? error.message : "Could not upload the profile photo.",
        "error",
      );
    } finally {
      setUploadingPhoto(false);
      if (photoInputRef.current) {
        photoInputRef.current.value = "";
      }
    }
  }

  async function handleCvUpload(files: FileList | File[]) {
    const file = Array.from(files)[0];
    if (!file) {
      return;
    }
    if (!selectedProfileId) {
      pushToast("Create the candidate profile before uploading a CV.", "error");
      return;
    }

    setUploadingCv(true);
    try {
      await uploadProfileSourceFile({
        profileId: selectedProfileId,
        file,
        normalize: true,
      });
      await refreshProfile(selectedProfileId);
      pushToast("CV uploaded and profile evidence refreshed.", "success");
    } catch (error) {
      pushToast(
        error instanceof Error ? error.message : "Could not upload the CV.",
        "error",
      );
    } finally {
      setUploadingCv(false);
      if (cvInputRef.current) {
        cvInputRef.current.value = "";
      }
    }
  }

  async function handleSourceDownload(source: ProfileSourceResponse) {
    const downloadUrl = sourceDownloadUrl(source);
    if (!downloadUrl) {
      pushToast("This uploaded file is not available for download.", "error");
      return;
    }

    try {
      const headers = new Headers();
      const accessToken = await getAccessToken();
      if (accessToken) {
        headers.set("Authorization", `Bearer ${accessToken}`);
      }

      const response = await fetch(
        downloadUrl.startsWith("http") ? downloadUrl : `${API_BASE_URL}${downloadUrl}`,
        {
          headers,
          cache: "no-store",
        },
      );
      if (!response.ok) {
        throw new Error(`Failed to download file: ${response.status}`);
      }

      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = source.file_name ?? "candidate-source";
      document.body.append(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objectUrl);
    } catch (error) {
      pushToast(
        error instanceof Error ? error.message : "Could not download this CV file.",
        "error",
      );
    }
  }

  const photoUrl = useProtectedAssetUrl(getProfilePhotoUrl(selectedProfile));
  const uploadedSources = useMemo(
    () => selectedProfile?.sources.filter((source) => Boolean(source.file_name)) ?? [],
    [selectedProfile],
  );

  if (loading) {
    return (
      <div className="app-loading-shell flex min-h-screen items-center justify-center">
        <Spinner className="h-10 w-10" />
      </div>
    );
  }

  return (
    <main className="relative min-h-screen overflow-hidden">
      <AnimatedBackdrop />

      <input
        ref={photoInputRef}
        type="file"
        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) {
            void handlePhotoUpload(file);
          }
        }}
      />
      <input
        ref={cvInputRef}
        type="file"
        accept=".pdf,.doc,.docx,.txt"
        className="hidden"
        onChange={(event) => {
          if (event.target.files) {
            void handleCvUpload(event.target.files);
          }
        }}
      />

      <div className="relative mx-auto flex min-h-screen max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <AppTopBar
          pageLabel="Profile"
          pageTitle="Candidate profile"
          profile={selectedProfile}
          secondaryHref="/"
          secondaryLabel="Resume workflow"
        />

        <header className="app-hero-surface rounded-[2.4rem] p-6 sm:p-8">
          <div className="flex flex-col gap-6">
            <div className="max-w-3xl">
              <h1 className="font-display text-4xl leading-tight text-ink sm:text-5xl">
                <LiveTypeText
                  phrases={[
                    "Manage the person behind the application pack.",
                    "Keep the candidate profile polished, current, and ready to tailor.",
                  ]}
                />
              </h1>
              <p className="mt-4 text-base leading-8 text-ink/70">
                Keep contact details, social links, profile photo, bio, and CV uploads in one
                place so the rest of Proteus CV always has the right candidate context.
              </p>
            </div>

            <div className="grid gap-3 lg:grid-cols-3">
              <div className="app-metric-surface rounded-[1.5rem] p-4">
                <div className="text-2xl font-semibold text-moss">
                  {selectedProfile?.sources.length ?? 0}
                </div>
                <div className="mt-1 text-xs uppercase tracking-[0.18em] text-ink/50">
                  Uploaded profile sources
                </div>
              </div>
              <div className="app-metric-surface rounded-[1.5rem] p-4">
                <div className="text-2xl font-semibold text-clay">
                  {selectedProfile?.fragments.length ?? 0}
                </div>
                <div className="mt-1 text-xs uppercase tracking-[0.18em] text-ink/50">
                  Evidence fragments
                </div>
              </div>
              <div className="app-metric-surface rounded-[1.5rem] p-4">
                <div className="text-2xl font-semibold text-ink">2 MB</div>
                <div className="mt-1 text-xs uppercase tracking-[0.18em] text-ink/50">
                  Max profile photo size
                </div>
              </div>
            </div>
          </div>
        </header>

        <div className="grid gap-6 xl:grid-cols-[0.36fr_0.64fr]">
          <aside className="space-y-6">
            <section className="app-panel-surface rounded-[2rem] p-6">
              <div className="text-xs uppercase tracking-[0.22em] text-ink/50">Profile photo</div>
              <div className="mt-5 flex flex-col items-center text-center">
                <div className="app-metric-surface flex h-36 w-36 items-center justify-center overflow-hidden rounded-full">
                  {photoUrl ? (
                    <img
                      src={photoUrl}
                      alt={selectedProfile?.title ?? "Candidate profile"}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="font-display text-4xl text-ink/48">
                      {selectedProfile?.title?.slice(0, 1)?.toUpperCase() ?? "C"}
                    </span>
                  )}
                </div>
                <div className="mt-4 font-medium text-ink">
                  {selectedProfile?.title ?? "Create a profile first"}
                </div>
                <div className="mt-2 text-sm leading-7 text-ink/62">
                  JPG, PNG, or WEBP up to 2 MB.
                </div>
                <button
                  type="button"
                  disabled={uploadingPhoto}
                  onClick={() => photoInputRef.current?.click()}
                  className="mt-5 inline-flex items-center justify-center gap-2 rounded-full bg-ink px-5 py-3 text-sm font-medium text-white transition hover:bg-moss disabled:opacity-50"
                >
                  {uploadingPhoto ? <Spinner /> : null}
                  {uploadingPhoto ? "Uploading..." : "Upload profile photo"}
                </button>
              </div>
            </section>

            <section className="app-panel-surface rounded-[2rem] p-6">
              <div className="text-xs uppercase tracking-[0.22em] text-ink/50">CV files</div>
              <div className="mt-4 space-y-3">
                {uploadedSources.length ? (
                  uploadedSources.map((source) => (
                    <div
                      key={source.id}
                      className="app-metric-surface rounded-[1.4rem] p-4"
                    >
                      <div className="font-medium text-ink">
                        {source.file_name ?? "Uploaded source"}
                      </div>
                      <div className="mt-1 text-sm text-ink/62">
                        {source.source_type.toUpperCase()}
                      </div>
                      {sourceDownloadUrl(source) ? (
                        <button
                          type="button"
                          onClick={() => void handleSourceDownload(source)}
                          className="mt-3 inline-flex text-sm font-medium text-moss"
                        >
                          Download
                        </button>
                      ) : null}
                    </div>
                  ))
                ) : (
                  <div className="app-metric-surface rounded-[1.4rem] p-4 text-sm text-ink/64">
                    No CV uploaded yet.
                  </div>
                )}
              </div>

              <button
                type="button"
                disabled={uploadingCv}
                onClick={() => cvInputRef.current?.click()}
                className="mt-5 inline-flex items-center justify-center gap-2 rounded-full bg-clay px-5 py-3 text-sm font-medium text-white transition hover:bg-moss disabled:opacity-50"
              >
                {uploadingCv ? <Spinner /> : null}
                {uploadingCv ? "Uploading CV..." : "Upload CV"}
              </button>
            </section>
          </aside>

          <section className="app-panel-surface rounded-[2rem] p-6 sm:p-8">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <div className="text-xs uppercase tracking-[0.22em] text-ink/50">
                  Candidate details
                </div>
                <h2 className="mt-3 font-display text-3xl text-ink">Edit profile</h2>
              </div>

              <label className="block">
                <span className="mb-2 block text-sm font-medium text-ink/68">
                  Existing profiles
                </span>
                <select
                  value={selectedProfileId ?? ""}
                  onChange={(event) => void handleProfileSelection(event.target.value)}
                  className="min-w-[16rem] rounded-[1.3rem] border border-black/10 bg-white/86 px-4 py-3 text-sm text-[#112339] outline-none transition focus:border-moss/35"
                >
                  <option value="">Create a new candidate profile</option>
                  {profiles.map((profile) => (
                    <option key={profile.id} value={profile.id}>
                      {profile.title}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="mt-8 grid gap-4 md:grid-cols-2">
              <label className="block">
                <span className="mb-2 block text-sm font-medium text-ink/68">Full name</span>
                <input
                  value={form.title}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, title: event.target.value }))
                  }
                  placeholder="Candidate full name"
                  className="w-full rounded-[1.35rem] border border-black/10 bg-white/86 px-4 py-3 text-sm text-[#112339] outline-none transition focus:border-moss/35"
                />
              </label>

              <label className="block">
                <span className="mb-2 block text-sm font-medium text-ink/68">
                  Professional title
                </span>
                <input
                  value={form.headline}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, headline: event.target.value }))
                  }
                  placeholder="Senior product designer, ML engineer, etc."
                  className="w-full rounded-[1.35rem] border border-black/10 bg-white/86 px-4 py-3 text-sm text-[#112339] outline-none transition focus:border-moss/35"
                />
              </label>

              <label className="block">
                <span className="mb-2 block text-sm font-medium text-ink/68">Email</span>
                <input
                  value={form.email}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, email: event.target.value }))
                  }
                  placeholder="candidate@email.com"
                  className="w-full rounded-[1.35rem] border border-black/10 bg-white/86 px-4 py-3 text-sm text-[#112339] outline-none transition focus:border-moss/35"
                />
              </label>

              <label className="block">
                <span className="mb-2 block text-sm font-medium text-ink/68">Phone number</span>
                <input
                  value={form.phone}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, phone: event.target.value }))
                  }
                  placeholder="+1 555 123 4567"
                  className="w-full rounded-[1.35rem] border border-black/10 bg-white/86 px-4 py-3 text-sm text-[#112339] outline-none transition focus:border-moss/35"
                />
              </label>

              <label className="block">
                <span className="mb-2 block text-sm font-medium text-ink/68">Location</span>
                <input
                  value={form.location}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, location: event.target.value }))
                  }
                  placeholder="City, Country"
                  className="w-full rounded-[1.35rem] border border-black/10 bg-white/86 px-4 py-3 text-sm text-[#112339] outline-none transition focus:border-moss/35"
                />
              </label>

              <label className="block">
                <span className="mb-2 block text-sm font-medium text-ink/68">
                  Target roles
                </span>
                <input
                  value={form.targetRoles}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, targetRoles: event.target.value }))
                  }
                  placeholder="Frontend engineer, product designer"
                  className="w-full rounded-[1.35rem] border border-black/10 bg-white/86 px-4 py-3 text-sm text-[#112339] outline-none transition focus:border-moss/35"
                />
              </label>
            </div>

            <label className="mt-4 block">
              <span className="mb-2 block text-sm font-medium text-ink/68">Short bio</span>
              <textarea
                value={form.summary}
                onChange={(event) =>
                  setForm((current) => ({ ...current, summary: event.target.value }))
                }
                placeholder="Write a short professional bio about the candidate."
                className="min-h-36 w-full rounded-[1.5rem] border border-black/10 bg-white/86 px-4 py-4 text-sm leading-7 text-[#112339] outline-none transition focus:border-moss/35"
              />
            </label>

            <div className="mt-8">
              <div className="text-xs uppercase tracking-[0.22em] text-ink/50">
                Professional websites
              </div>
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                {PROFILE_LINK_FIELDS.map((field) => (
                  <label key={field.key} className="block">
                    <span className="mb-2 block text-sm font-medium text-ink/68">
                      {field.label}
                    </span>
                    <input
                      value={form.professionalLinks[field.key] ?? ""}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          professionalLinks: {
                            ...current.professionalLinks,
                            [field.key]: event.target.value,
                          },
                        }))
                      }
                      placeholder={field.placeholder}
                      className="w-full rounded-[1.35rem] border border-black/10 bg-white/86 px-4 py-3 text-sm text-[#112339] outline-none transition focus:border-moss/35"
                    />
                  </label>
                ))}
              </div>
            </div>

            <div className="mt-8 flex flex-wrap gap-3">
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave()}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-ink px-6 py-3 font-medium text-white transition hover:bg-moss disabled:opacity-50"
              >
                {saving ? <Spinner /> : null}
                {saving ? "Saving..." : selectedProfileId ? "Save changes" : "Create profile"}
              </button>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
