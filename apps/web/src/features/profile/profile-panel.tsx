"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { Panel } from "@/components/panel";
import { Spinner } from "@/components/spinner";
import { useToast } from "@/components/toast-provider";
import { API_BASE_URL } from "@/lib/constants";
import {
  createProfile,
  createProfileSource,
  getProfile,
  normalizeProfile,
  patchProfile,
  uploadProfileSourceFile,
} from "@/services/api.profiles";
import type { ProfileDetailResponse, ProfileResponse } from "@/types/api";

function fragmentTypeLabel(fragmentType: string) {
  return fragmentType.replaceAll("_", " ");
}

export function ProfilePanel({
  profiles,
  selectedProfile,
  selectedProfileId,
  onProfilesChange,
  onSelectProfile,
}: {
  profiles: ProfileResponse[];
  selectedProfile: ProfileDetailResponse | null;
  selectedProfileId: string | null;
  onProfilesChange: (profiles: ProfileResponse[]) => void;
  onSelectProfile: (profile: ProfileDetailResponse | null) => void;
}) {
  const { pushToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [form, setForm] = useState({
    title: "",
    headline: "",
    summary: "",
    location: "",
    targetRoles: "",
  });
  const [sourceText, setSourceText] = useState("");
  const [dragging, setDragging] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const [savingTextSource, setSavingTextSource] = useState(false);

  useEffect(() => {
    if (!selectedProfileId) {
      setForm({
        title: "",
        headline: "",
        summary: "",
        location: "",
        targetRoles: "",
      });
      return;
    }
    void getProfile(selectedProfileId).then((profile) => {
      onSelectProfile(profile);
      setForm({
        title: profile.title,
        headline: profile.headline ?? "",
        summary: profile.summary ?? "",
        location: profile.location ?? "",
        targetRoles: profile.target_roles.join(", "),
      });
    });
  }, [selectedProfileId, onSelectProfile]);

  const selectedProfileSummary = useMemo(
    () => profiles.find((profile) => profile.id === selectedProfileId) ?? null,
    [profiles, selectedProfileId],
  );

  const fragmentCounts = useMemo(() => {
    if (!selectedProfile) {
      return [] as Array<[string, number]>;
    }
    const counts = new Map<string, number>();
    selectedProfile.fragments.forEach((fragment) => {
      counts.set(fragment.fragment_type, (counts.get(fragment.fragment_type) ?? 0) + 1);
    });
    return Array.from(counts.entries()).sort((left, right) => right[1] - left[1]);
  }, [selectedProfile]);

  async function refreshSelectedProfile(profileId: string) {
    const detail = await getProfile(profileId);
    onSelectProfile(detail);
    onProfilesChange(
      profiles.some((profile) => profile.id === detail.id)
        ? profiles.map((profile) => (profile.id === detail.id ? detail : profile))
        : [detail, ...profiles],
    );
    return detail;
  }

  async function handleCreateOrUpdate() {
    if (!form.title.trim()) {
      pushToast("Profile title is required.", "error");
      return;
    }
    setSavingProfile(true);
    try {
      const payload = {
        title: form.title.trim(),
        headline: form.headline.trim() || undefined,
        summary: form.summary.trim() || undefined,
        location: form.location.trim() || undefined,
        target_roles: form.targetRoles
          .split(",")
          .map((value) => value.trim())
          .filter(Boolean),
      };
      if (selectedProfileId) {
        await patchProfile(selectedProfileId, payload);
        await refreshSelectedProfile(selectedProfileId);
        pushToast("Profile updated.", "success");
      } else {
        const created = await createProfile(payload);
        const detail = await refreshSelectedProfile(created.id);
        onSelectProfile(detail);
        pushToast("Profile created.", "success");
      }
    } catch (error) {
      pushToast(error instanceof Error ? error.message : "Could not save profile.", "error");
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleTextSourceIngest() {
    if (!selectedProfileId || !sourceText.trim()) {
      pushToast("Select a profile and add text before ingesting.", "error");
      return;
    }
    setSavingTextSource(true);
    try {
      await createProfileSource({
        profile_id: selectedProfileId,
        source_type: "txt",
        raw_text: sourceText,
        file_name: "pasted-source.txt",
        metadata_json: { upload_mode: "manual_text" },
      });
      await normalizeProfile(selectedProfileId);
      const refreshed = await refreshSelectedProfile(selectedProfileId);
      setSourceText("");
      pushToast(`Profile normalized into ${refreshed.fragments.length} fragments.`, "success");
    } catch (error) {
      pushToast(error instanceof Error ? error.message : "Normalization failed.", "error");
    } finally {
      setSavingTextSource(false);
    }
  }

  async function handleFiles(files: FileList | File[]) {
    if (!selectedProfileId) {
      pushToast("Create or select a profile before uploading files.", "error");
      return;
    }
    const nextFiles = Array.from(files);
    if (!nextFiles.length) {
      return;
    }
    setUploadingFiles(true);
    try {
      for (const file of nextFiles) {
        await uploadProfileSourceFile({
          profileId: selectedProfileId,
          file,
          normalize: true,
        });
      }
      const refreshed = await refreshSelectedProfile(selectedProfileId);
      pushToast(
        `Uploaded ${nextFiles.length} file${nextFiles.length > 1 ? "s" : ""} and refreshed ${refreshed.fragments.length} fragments.`,
        "success",
      );
    } catch (error) {
      pushToast(error instanceof Error ? error.message : "Upload failed.", "error");
    } finally {
      setUploadingFiles(false);
    }
  }

  return (
    <Panel eyebrow="Profile" title="Master candidate profile">
      <div className="space-y-6">
        <div className="grid gap-5 xl:grid-cols-[1.1fr_0.9fr]">
          <div className="rounded-[1.75rem] border border-black/10 bg-paper/72 p-5">
            <div className="text-xs uppercase tracking-[0.16em] text-ink/52">Profile details</div>
            <div className="mt-4 space-y-4">
              <label className="block">
                <span className="mb-2 block text-sm font-medium text-ink/70">Existing profiles</span>
                <select
                  value={selectedProfileId ?? ""}
                  onChange={(event) => {
                    const value = event.target.value;
                    if (!value) {
                      onSelectProfile(null);
                      return;
                    }
                    void getProfile(value).then(onSelectProfile);
                  }}
                  className="w-full rounded-2xl border border-black/10 bg-white/80 px-4 py-3"
                >
                  <option value="">Create a new profile</option>
                  {profiles.map((profile) => (
                    <option key={profile.id} value={profile.id}>
                      {profile.title}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid gap-4 md:grid-cols-2">
                <input
                  className="rounded-2xl border border-black/10 bg-white/80 px-4 py-3"
                  placeholder="Candidate name"
                  value={form.title}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, title: event.target.value }))
                  }
                />
                <input
                  className="rounded-2xl border border-black/10 bg-white/80 px-4 py-3"
                  placeholder="Headline"
                  value={form.headline}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, headline: event.target.value }))
                  }
                />
              </div>

              <textarea
                className="min-h-28 w-full rounded-2xl border border-black/10 bg-white/80 px-4 py-3"
                placeholder="Professional summary"
                value={form.summary}
                onChange={(event) =>
                  setForm((current) => ({ ...current, summary: event.target.value }))
                }
              />

              <div className="grid gap-4 md:grid-cols-2">
                <input
                  className="rounded-2xl border border-black/10 bg-white/80 px-4 py-3"
                  placeholder="Location"
                  value={form.location}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, location: event.target.value }))
                  }
                />
                <input
                  className="rounded-2xl border border-black/10 bg-white/80 px-4 py-3"
                  placeholder="Target roles, comma separated"
                  value={form.targetRoles}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, targetRoles: event.target.value }))
                  }
                />
              </div>

              <button
                type="button"
                onClick={() => void handleCreateOrUpdate()}
                disabled={savingProfile || !form.title.trim()}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-moss px-5 py-3 font-medium text-white disabled:opacity-50"
              >
                {savingProfile ? <Spinner /> : null}
                {selectedProfileSummary ? "Save profile" : "Create profile"}
              </button>
            </div>
          </div>

          <div className="space-y-4">
            <div
              onDragOver={(event) => {
                event.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(event) => {
                event.preventDefault();
                setDragging(false);
                void handleFiles(event.dataTransfer.files);
              }}
              className={`rounded-[1.75rem] border-2 border-dashed px-5 py-8 text-center transition ${
                dragging ? "border-moss bg-moss/5" : "border-black/10 bg-paper/60"
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.docx,.txt"
                multiple
                className="hidden"
                onChange={(event) => {
                  if (event.target.files) {
                    void handleFiles(event.target.files);
                  }
                }}
              />
              <div className="text-xs uppercase tracking-[0.16em] text-ink/52">Resume upload</div>
              <div className="mt-2 font-medium text-ink">Drag and drop PDF, DOCX, or TXT resumes</div>
              <p className="mt-2 text-sm leading-7 text-ink/70">
                Files are stored server-side, extracted immediately, and normalized into evidence
                fragments.
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingFiles || !selectedProfileId}
                className="mt-4 inline-flex items-center justify-center gap-2 rounded-full border border-black/10 bg-white/85 px-5 py-3 font-medium text-ink disabled:opacity-50"
              >
                {uploadingFiles ? <Spinner /> : null}
                {uploadingFiles ? "Uploading..." : "Choose files"}
              </button>
            </div>

            <div className="rounded-[1.75rem] border border-black/10 bg-paper/72 p-5">
              <div className="text-xs uppercase tracking-[0.16em] text-ink/52">Manual source input</div>
              <textarea
                className="mt-4 min-h-44 w-full rounded-2xl border border-black/10 bg-white/80 px-4 py-3"
                placeholder="Paste raw resume, LinkedIn export, or long-form career inventory here."
                value={sourceText}
                onChange={(event) => setSourceText(event.target.value)}
              />
              <button
                type="button"
                onClick={() => void handleTextSourceIngest()}
                disabled={savingTextSource || !selectedProfileId || !sourceText.trim()}
                className="mt-4 inline-flex items-center justify-center gap-2 rounded-full border border-black/10 bg-white/85 px-5 py-3 font-medium text-ink disabled:opacity-50"
              >
                {savingTextSource ? <Spinner /> : null}
                {savingTextSource ? "Normalizing..." : "Ingest pasted text"}
              </button>
            </div>
          </div>
        </div>

        {selectedProfile ? (
          <>
            <div className="rounded-[1.75rem] border border-black/10 bg-white/78 p-5">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div>
                  <div className="text-xs uppercase tracking-[0.16em] text-ink/50">Profile snapshot</div>
                  <div className="mt-2 font-display text-3xl text-ink">{selectedProfile.title}</div>
                  {selectedProfile.headline ? (
                    <div className="mt-1 text-base text-ink/70">{selectedProfile.headline}</div>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-2">
                  <span className="rounded-full border border-black/10 bg-paper px-3 py-1 text-xs uppercase tracking-[0.12em] text-ink/60">
                    v{selectedProfile.version}
                  </span>
                  {selectedProfile.location ? (
                    <span className="rounded-full border border-black/10 bg-paper px-3 py-1 text-xs uppercase tracking-[0.12em] text-ink/60">
                      {selectedProfile.location}
                    </span>
                  ) : null}
                  {selectedProfile.target_roles.map((role) => (
                    <span
                      key={role}
                      className="rounded-full border border-moss/15 bg-moss/8 px-3 py-1 text-xs uppercase tracking-[0.12em] text-moss"
                    >
                      {role}
                    </span>
                  ))}
                </div>
              </div>
              {selectedProfile.summary ? (
                <p className="mt-4 max-w-4xl text-sm leading-8 text-ink/74">{selectedProfile.summary}</p>
              ) : null}
              {fragmentCounts.length ? (
                <div className="mt-4 flex flex-wrap gap-2">
                  {fragmentCounts.map(([fragmentType, count]) => (
                    <span
                      key={fragmentType}
                      className="rounded-full border border-black/10 bg-paper px-3 py-1 text-xs uppercase tracking-[0.12em] text-ink/60"
                    >
                      {count} {fragmentTypeLabel(fragmentType)}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>

            <div className="grid gap-5 xl:grid-cols-2">
              <details className="rounded-[1.75rem] border border-black/10 bg-paper/72 p-5" open>
                <summary className="cursor-pointer text-lg font-medium text-ink">
                  Stored sources ({selectedProfile.sources.length})
                </summary>
                <div className="mt-4 space-y-4">
                  {selectedProfile.sources.length ? (
                    selectedProfile.sources.map((source) => (
                      <details
                        key={source.id}
                        className="rounded-[1.5rem] border border-black/10 bg-white/82 p-4"
                      >
                        <summary className="cursor-pointer">
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <div className="font-medium text-ink">
                                {source.file_name ?? source.source_type}
                              </div>
                              <div className="text-xs uppercase tracking-[0.14em] text-ink/55">
                                {source.source_type}
                              </div>
                            </div>
                            <a
                              href={`${API_BASE_URL}/v1/profile-sources/${source.id}/download`}
                              className="rounded-full border border-black/10 bg-paper px-3 py-1 text-sm font-medium text-moss"
                              onClick={(event) => event.stopPropagation()}
                            >
                              Download
                            </a>
                          </div>
                          <p className="mt-3 line-clamp-3 text-sm leading-6 text-ink/70">
                            {source.raw_text}
                          </p>
                        </summary>
                        <pre className="mt-4 max-h-64 overflow-y-auto whitespace-pre-wrap rounded-xl bg-paper/85 p-3 font-mono text-xs leading-6 text-ink/72">
                          {source.raw_text}
                        </pre>
                      </details>
                    ))
                  ) : (
                    <p className="text-sm text-ink/70">No uploaded or pasted profile sources yet.</p>
                  )}
                </div>
              </details>

              <details className="rounded-[1.75rem] border border-black/10 bg-paper/72 p-5" open>
                <summary className="cursor-pointer text-lg font-medium text-ink">
                  Evidence fragments ({selectedProfile.fragments.length})
                </summary>
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  {selectedProfile.fragments.length ? (
                    selectedProfile.fragments.slice(0, 12).map((fragment) => (
                      <div
                        key={fragment.id}
                        className="rounded-[1.5rem] border border-black/10 bg-white/82 p-4"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="text-xs uppercase tracking-[0.14em] text-ink/52">
                            {fragmentTypeLabel(fragment.fragment_type)}
                          </div>
                          {fragment.provenance.file_name ? (
                            <div className="text-[11px] uppercase tracking-[0.12em] text-ink/42">
                              {String(fragment.provenance.file_name)}
                            </div>
                          ) : null}
                        </div>
                        <div className="mt-3 text-sm leading-7 text-ink/80">{fragment.content}</div>
                        {fragment.skills.length ? (
                          <div className="mt-3 flex flex-wrap gap-2">
                            {fragment.skills.map((skill) => (
                              <span
                                key={skill}
                                className="rounded-full border border-black/10 bg-paper px-3 py-1 text-xs uppercase tracking-[0.12em] text-ink/60"
                              >
                                {skill}
                              </span>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    ))
                  ) : (
                    <p className="text-sm text-ink/70">Fragments will appear after normalization.</p>
                  )}
                </div>
                {selectedProfile.fragments.length > 12 ? (
                  <p className="mt-4 text-sm text-ink/65">
                    Showing the first 12 fragments. Additional fragments stay available through the
                    API and tailoring engine.
                  </p>
                ) : null}
              </details>
            </div>
          </>
        ) : null}
      </div>
    </Panel>
  );
}
