"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { LiveTypeText } from "@/components/live-type-text";
import { Spinner } from "@/components/spinner";
import { useToast } from "@/components/toast-provider";
import { getJobPost, getUsage, seedDemoWorkspace } from "@/services/api.jobs";
import { createProfile, getProfile, listProfiles, uploadProfileSourceFile } from "@/services/api.profiles";
import type { ProfileDetailResponse, ProfileResponse, UsageResponse } from "@/types/api";

import {
  FLOW_STEPS,
  MetricTile,
  WorkflowPageShell,
  buildGenerateHref,
  buildJobHref,
  buildResultsHref,
  formatRelativeDate,
  hasReadableJobText,
  humanizeFilename,
  mergeProfiles,
} from "./workflow-shared";

export function DashboardWorkspace() {
  const router = useRouter();
  const { pushToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [profiles, setProfiles] = useState<ProfileResponse[]>([]);
  const [selectedProfile, setSelectedProfile] = useState<ProfileDetailResponse | null>(null);
  const [usage, setUsage] = useState<UsageResponse | null>(null);
  const [bootstrapping, setBootstrapping] = useState(true);
  const [dragging, setDragging] = useState(false);
  const [uploadingResume, setUploadingResume] = useState(false);
  const [loadingDemo, setLoadingDemo] = useState(false);

  const loadWorkspace = useCallback(async () => {
    setBootstrapping(true);
    try {
      const [profilesResult, usageResult] = await Promise.all([listProfiles(), getUsage()]);
      setProfiles(profilesResult);
      setUsage(usageResult);

      if (profilesResult[0]) {
        const detail = await getProfile(profilesResult[0].id);
        setSelectedProfile(detail);
      } else {
        setSelectedProfile(null);
      }
    } catch (error) {
      pushToast(
        error instanceof Error ? error.message : "Failed to load Proteus CV.",
        "error",
      );
    } finally {
      setBootstrapping(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  async function handleResumeUpload(files: FileList | File[]) {
    const file = Array.from(files)[0];
    if (!file) {
      return;
    }

    setUploadingResume(true);
    try {
      const createdProfile = await createProfile({
        title: humanizeFilename(file.name),
      });
      await uploadProfileSourceFile({
        profileId: createdProfile.id,
        file,
        normalize: true,
      });
      const detail = await getProfile(createdProfile.id);

      setProfiles((current) => mergeProfiles(current, detail));
      setSelectedProfile(detail);
      pushToast(
        `Resume uploaded. ${detail.fragments.length} evidence fragments are ready.`,
        "success",
      );
      router.push(buildJobHref(detail.id, { focus: "intake" }), { scroll: false });
    } catch (error) {
      pushToast(
        error instanceof Error ? error.message : "Could not upload the CV.",
        "error",
      );
    } finally {
      setUploadingResume(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  }

  async function handleSeedDemo() {
    setLoadingDemo(true);
    try {
      const demo = await seedDemoWorkspace();
      pushToast("Demo workspace loaded.", "success");

      if (demo.tailoring_run_id) {
        router.push(buildResultsHref(demo.tailoring_run_id));
        return;
      }

      const demoJob = await getJobPost(demo.job_post_id);
      if (hasReadableJobText(demoJob)) {
        router.push(
          buildGenerateHref(demo.profile_id, demo.job_post_id, null, { focus: "options" }),
          { scroll: false },
        );
        return;
      }

      router.push(buildJobHref(demo.profile_id, { focus: "intake" }), { scroll: false });
    } catch (error) {
      pushToast(
        error instanceof Error ? error.message : "Could not load the demo workspace.",
        "error",
      );
    } finally {
      setLoadingDemo(false);
    }
  }

  if (bootstrapping) {
    return (
      <div className="app-loading-shell flex min-h-screen items-center justify-center">
        <Spinner className="h-10 w-10" />
      </div>
    );
  }

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.doc,.docx,.txt"
        className="hidden"
        onChange={(event) => {
          if (event.target.files) {
            void handleResumeUpload(event.target.files);
          }
        }}
      />

      <WorkflowPageShell
        profile={selectedProfile}
        pageLabel="Step 1"
        pageTitle="Upload candidate CV"
        currentStep="upload"
        eyebrow="Proteus CV"
        title={
          <LiveTypeText
            phrases={[
              "Upload once and turn a master CV into reusable application evidence.",
              "Start with the resume, then let Proteus CV carry the rest of the workflow.",
            ]}
          />
        }
        description="Proteus CV ingests source material, normalizes it into grounded profile fragments, aligns it to a target role, then generates reviewable resume and cover-letter drafts. This first page keeps the action simple: explain the platform clearly and let the candidate upload their CV."
        actions={
          <>
            <button
              type="button"
              disabled={uploadingResume}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-2 rounded-full bg-ink px-6 py-3 font-medium text-white transition hover:bg-moss disabled:opacity-50"
            >
              {uploadingResume ? <Spinner /> : null}
              {uploadingResume ? "Uploading CV..." : "Upload candidate CV"}
            </button>
            <button
              type="button"
              disabled={loadingDemo}
              onClick={() => void handleSeedDemo()}
              className="inline-flex items-center justify-center gap-2 rounded-full border border-black/10 bg-white/80 px-6 py-3 font-medium text-ink transition hover:border-clay/35 hover:text-clay disabled:opacity-50"
            >
              {loadingDemo ? <Spinner /> : null}
              {loadingDemo ? "Loading demo..." : "Load demo workspace"}
            </button>
          </>
        }
        metrics={
          <div className="grid gap-3 sm:grid-cols-3">
            <MetricTile
              label="Credits Left"
              value={String(usage?.remaining_credits ?? "—")}
              accent="text-moss"
            />
            <MetricTile
              label="Profiles"
              value={String(profiles.length)}
              accent="text-clay"
            />
            <MetricTile
              label="Generated Docs"
              value={String(usage?.lifetime_generated ?? 0)}
            />
          </div>
        }
        navigationItems={[
          { id: FLOW_STEPS[0].id, state: "active" },
          {
            id: FLOW_STEPS[1].id,
            state: selectedProfile ? "complete" : "idle",
            href: selectedProfile ? buildJobHref(selectedProfile.id, { focus: "intake" }) : null,
          },
          { id: FLOW_STEPS[2].id, state: "idle" },
          { id: FLOW_STEPS[3].id, state: "idle" },
        ]}
        sideContent={
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="app-panel-surface rounded-[1.8rem] p-5">
                <div className="text-xs uppercase tracking-[0.2em] text-ink/46">
                  Platform promise
                </div>
                <div className="mt-3 font-display text-2xl text-ink">Grounded drafting</div>
                <p className="mt-3 text-sm leading-7 text-ink/64">
                  Parse the resume once, keep the evidence, and reuse it across applications.
                </p>
              </div>
              <div className="app-panel-surface rounded-[1.8rem] p-5">
                <div className="text-xs uppercase tracking-[0.2em] text-ink/46">
                  Next step
                </div>
                <div className="mt-3 font-display text-2xl text-ink">Role targeting</div>
                <p className="mt-3 text-sm leading-7 text-ink/64">
                  As soon as the upload is complete, the candidate moves to job URL or raw JD input.
                </p>
              </div>
            </div>

            <div className="app-panel-surface rounded-[1.8rem] p-5">
              <div className="text-xs uppercase tracking-[0.2em] text-ink/46">
                Latest candidate context
              </div>
              <div className="mt-3 font-display text-2xl text-ink">
                {selectedProfile?.title ?? "No uploaded profile yet"}
              </div>
              <p className="mt-3 text-sm leading-7 text-ink/64">
                {selectedProfile
                  ? `${selectedProfile.fragments.length} evidence fragments are ready for the next role-targeting step.`
                  : "Upload the first CV to create the reusable candidate profile that powers the rest of the workflow."}
              </p>
              {selectedProfile ? (
                <button
                  type="button"
                  onClick={() =>
                    router.push(buildJobHref(selectedProfile.id, { focus: "intake" }), {
                      scroll: false,
                    })
                  }
                  className="mt-5 rounded-full bg-ink px-4 py-2 text-sm font-medium text-white transition hover:bg-moss"
                >
                  Continue with this profile
                </button>
              ) : null}
            </div>
          </>
        }
      >
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.04fr)_minmax(0,0.96fr)]">
          <div
            className={`app-panel-surface rounded-[2rem] border border-dashed p-8 transition ${
              dragging ? "app-upload-surface-dragging border-moss" : "app-upload-surface"
            }`}
            onDragEnter={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={(event) => {
              event.preventDefault();
              setDragging(false);
            }}
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              if (event.dataTransfer.files?.length) {
                void handleResumeUpload(event.dataTransfer.files);
              }
            }}
          >
            <div className="text-xs uppercase tracking-[0.22em] text-ink/46">
              Candidate upload
            </div>
            <h2 className="mt-4 font-display text-3xl text-ink sm:text-4xl">
              One upload starts the whole platform workflow.
            </h2>
            <p className="mt-4 max-w-2xl text-sm leading-7 text-ink/66">
              Use PDF, DOCX, DOC, or TXT. Proteus CV creates the candidate profile behind the
              scenes, extracts the supporting evidence, and sends the user straight into job
              targeting.
            </p>

            <div className="mt-8 flex flex-wrap gap-3">
              <button
                type="button"
                disabled={uploadingResume}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-ink px-6 py-3 font-medium text-white transition hover:bg-moss disabled:opacity-50"
              >
                {uploadingResume ? <Spinner /> : null}
                {uploadingResume ? "Uploading CV..." : "Choose CV file"}
              </button>
            </div>

            <div className="mt-8 grid gap-3 sm:grid-cols-4">
              {["PDF", "DOCX", "DOC", "TXT"].map((format) => (
                <div
                  key={format}
                  className="app-metric-surface rounded-[1.25rem] px-4 py-3 text-sm text-ink/62"
                >
                  {format}
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-6">
            <div className="app-panel-surface rounded-[1.9rem] p-6">
              <div className="text-xs uppercase tracking-[0.2em] text-ink/46">
                What Proteus CV does
              </div>
              <div className="mt-5 space-y-4">
                {[
                  "Ingest long-form source material and keep the provenance of candidate claims.",
                  "Normalize raw resumes into profile fragments that can be matched against job requirements.",
                  "Generate grounded drafts and export polished resume and cover-letter artifacts.",
                ].map((item, index) => (
                  <div
                    key={item}
                    className="flex gap-4 border-b border-black/8 pb-4 last:border-b-0 last:pb-0"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink/6 text-sm font-semibold text-ink">
                      {index + 1}
                    </span>
                    <p className="text-sm leading-7 text-ink/66">{item}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="app-panel-surface rounded-[1.9rem] p-6">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="text-xs uppercase tracking-[0.2em] text-ink/46">
                    Existing profiles
                  </div>
                  <div className="mt-2 text-sm text-ink/64">
                    Jump into the next step with a profile that already exists.
                  </div>
                </div>
              </div>

              <div className="mt-5 space-y-3">
                {profiles.length ? (
                  profiles.slice(0, 4).map((profile) => (
                    <button
                      key={profile.id}
                      type="button"
                      onClick={() =>
                        router.push(buildJobHref(profile.id, { focus: "intake" }), {
                          scroll: false,
                        })
                      }
                      className="app-metric-surface flex w-full items-center justify-between rounded-[1.4rem] px-4 py-4 text-left transition hover:border-moss/25 hover:bg-white/90"
                    >
                      <div>
                        <div className="font-medium text-ink">{profile.title}</div>
                        <div className="mt-1 text-sm text-ink/60">
                          Updated {formatRelativeDate(profile.updated_at)}
                        </div>
                      </div>
                      <div className="rounded-full border border-black/10 bg-white/12 px-3 py-1 text-[11px] uppercase tracking-[0.16em] text-ink/60">
                        Continue
                      </div>
                    </button>
                  ))
                ) : (
                  <div className="app-metric-surface rounded-[1.4rem] p-4 text-sm text-ink/64">
                    No profiles yet. The first upload will create the reusable candidate record.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </WorkflowPageShell>
    </>
  );
}
