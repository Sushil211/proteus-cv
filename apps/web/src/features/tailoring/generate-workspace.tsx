"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { Spinner } from "@/components/spinner";
import { useToast } from "@/components/toast-provider";
import { useJobStatus } from "@/hooks/use-job-status";
import { createTailoringRun, getJobPost, getTailoringRun } from "@/services/api.jobs";
import { getProfile } from "@/services/api.profiles";
import type { DocumentType, JobPostResponse, ProfileDetailResponse, TailoringRunResponse } from "@/types/api";

import {
  FLOW_STEPS,
  MetricTile,
  RUN_PHASES,
  RUN_STATUS_COPY,
  TAILORING_STATUS_RANK,
  WorkflowPageShell,
  buildGenerateHref,
  buildJobHref,
  buildResultsHref,
  buildUploadHref,
  hasReadableJobText,
} from "./workflow-shared";

export function GenerateWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { pushToast } = useToast();

  const profileId = searchParams.get("profileId");
  const jobPostId = searchParams.get("jobPostId");
  const runId = searchParams.get("runId");
  const focusTarget = searchParams.get("focus");
  const optionsPanelRef = useRef<HTMLDivElement | null>(null);

  const [selectedProfile, setSelectedProfile] = useState<ProfileDetailResponse | null>(null);
  const [jobPost, setJobPost] = useState<JobPostResponse | null>(null);
  const [tailoringRun, setTailoringRun] = useState<TailoringRunResponse | null>(null);
  const [bootstrapping, setBootstrapping] = useState(true);
  const [resumeEnabled, setResumeEnabled] = useState(true);
  const [coverLetterEnabled, setCoverLetterEnabled] = useState(true);
  const [startingRun, setStartingRun] = useState(false);

  const { run, error: pollingError } = useJobStatus(runId);

  const loadWorkspace = useCallback(async () => {
    if (!profileId || !jobPostId) {
      setBootstrapping(false);
      return;
    }

    setBootstrapping(true);
    try {
      const [profile, role, existingRun] = await Promise.all([
        getProfile(profileId),
        getJobPost(jobPostId),
        runId ? getTailoringRun(runId) : Promise.resolve(null),
      ]);

      setSelectedProfile(profile);
      setJobPost(role);
      setTailoringRun(existingRun);
    } catch (error) {
      pushToast(
        error instanceof Error ? error.message : "Failed to load the generation step.",
        "error",
      );
    } finally {
      setBootstrapping(false);
    }
  }, [jobPostId, profileId, pushToast, runId]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  useEffect(() => {
    if (bootstrapping || focusTarget !== "options") {
      return;
    }

    const panel = optionsPanelRef.current;
    if (!panel) {
      return;
    }

    let focusTimeout: number | undefined;
    const animationFrame = window.requestAnimationFrame(() => {
      panel.scrollIntoView({ behavior: "smooth", block: "start" });
      focusTimeout = window.setTimeout(() => {
        const targetButton = panel.querySelector("button") as HTMLButtonElement | null;
        targetButton?.focus({ preventScroll: true });
      }, 280);
    });

    return () => {
      window.cancelAnimationFrame(animationFrame);
      if (focusTimeout) {
        window.clearTimeout(focusTimeout);
      }
    };
  }, [bootstrapping, focusTarget]);

  useEffect(() => {
    if (run) {
      setTailoringRun(run);
    }
  }, [run]);

  useEffect(() => {
    if (pollingError) {
      pushToast(pollingError, "error");
    }
  }, [pollingError, pushToast]);

  useEffect(() => {
    if (tailoringRun?.status === "review_ready") {
      router.replace(buildResultsHref(tailoringRun.id, { focus: "preview" }), {
        scroll: false,
      });
    }
  }, [router, tailoringRun]);

  async function handleGenerateDrafts() {
    if (!profileId || !jobPostId || !selectedProfile || !jobPost) {
      pushToast("Upload a CV and save a job before generating drafts.", "error");
      return;
    }
    if (!hasReadableJobText(jobPost)) {
      pushToast("This role still needs readable job-description text.", "error");
      return;
    }

    const docTypes: DocumentType[] = [];
    if (resumeEnabled) {
      docTypes.push("resume");
    }
    if (coverLetterEnabled) {
      docTypes.push("cover_letter");
    }
    if (!docTypes.length) {
      pushToast("Choose at least one document to generate.", "error");
      return;
    }

    setStartingRun(true);
    try {
      const nextRun = await createTailoringRun({
        profile_id: selectedProfile.id,
        job_post_id: jobPost.id,
        doc_types: docTypes,
      });

      setTailoringRun(nextRun);
      router.replace(buildGenerateHref(profileId, jobPostId, nextRun.id), { scroll: false });
      pushToast(
        nextRun.status === "review_ready"
          ? "Grounded drafts are ready."
          : "Grounded draft generation has started.",
        "success",
      );
    } catch (error) {
      pushToast(
        error instanceof Error ? error.message : "Could not start grounded draft generation.",
        "error",
      );
    } finally {
      setStartingRun(false);
    }
  }

  const progressCopy = RUN_STATUS_COPY[tailoringRun?.status ?? "queued"];
  const progressPercentage = tailoringRun?.progress_percentage ?? 0;

  if (bootstrapping) {
    return (
      <div className="app-loading-shell flex min-h-screen items-center justify-center">
        <Spinner className="h-10 w-10" />
      </div>
    );
  }

  if (!profileId || !jobPostId || !selectedProfile || !jobPost) {
    return (
      <WorkflowPageShell
        profile={null}
        pageLabel="Step 3"
        pageTitle="Generate grounded drafts"
        currentStep="drafts"
        eyebrow="Proteus CV"
        title="Set up the first two steps before generating."
        description="This page needs both a candidate profile and a saved role with readable job text."
        actions={
          <button
            type="button"
            onClick={() => router.push(buildUploadHref())}
            className="rounded-full bg-ink px-6 py-3 font-medium text-white transition hover:bg-moss"
          >
            Back to upload
          </button>
        }
        navigationItems={[
          { id: FLOW_STEPS[0].id, state: "complete", href: buildUploadHref() },
          { id: FLOW_STEPS[1].id, state: "complete" },
          { id: FLOW_STEPS[2].id, state: "active" },
          { id: FLOW_STEPS[3].id, state: "idle" },
        ]}
        sideContent={null}
        bandTone="dark"
      >
        <div className="rounded-[2rem] border border-white/12 bg-white/[0.06] p-8 text-sm leading-7 text-white/72">
          Upload the candidate CV, save the job description, and then come back here to choose the
          generated outputs and watch the progress bar.
        </div>
      </WorkflowPageShell>
    );
  }

  return (
    <WorkflowPageShell
      profile={selectedProfile}
      pageLabel="Step 3"
      pageTitle="Generate grounded drafts"
      currentStep="drafts"
      eyebrow="Generate drafts"
      title="Choose the outputs, then let Proteus CV run the pipeline."
      description="This page presents the grounded draft options, runs the generation workflow, and shows live progress while the system reads the role, matches evidence, writes drafts, and validates the result."
      metrics={
        <div className="grid gap-3 sm:grid-cols-3">
          <MetricTile
            label="Candidate Fragments"
            value={String(selectedProfile.fragments.length)}
            accent="text-moss"
          />
          <MetricTile
            label="Requested Drafts"
            value={String(Number(resumeEnabled) + Number(coverLetterEnabled))}
            accent="text-clay"
          />
          <MetricTile
            label="Current Progress"
            value={tailoringRun ? `${progressPercentage}%` : "Not started"}
          />
        </div>
      }
      navigationItems={[
        { id: FLOW_STEPS[0].id, state: "complete", href: buildUploadHref() },
        { id: FLOW_STEPS[1].id, state: "complete", href: buildJobHref(profileId) },
        { id: FLOW_STEPS[2].id, state: "active" },
        {
          id: FLOW_STEPS[3].id,
          state: tailoringRun?.status === "review_ready" ? "complete" : "idle",
          href:
            tailoringRun?.status === "review_ready"
              ? buildResultsHref(tailoringRun.id, { focus: "preview" })
              : null,
        },
      ]}
      sideContent={
        <>
          <div className="app-panel-surface rounded-[1.8rem] p-5">
            <div className="text-xs uppercase tracking-[0.2em] text-ink/46">Candidate</div>
            <div className="mt-3 font-display text-2xl text-ink">{selectedProfile.title}</div>
            <p className="mt-3 text-sm leading-7 text-ink/64">
              {selectedProfile.fragments.length} grounded fragments are ready to match against the
              selected role.
            </p>
          </div>
          <div className="app-panel-surface rounded-[1.8rem] p-5">
            <div className="text-xs uppercase tracking-[0.2em] text-ink/46">Target role</div>
            <div className="mt-3 font-display text-2xl text-ink">
              {jobPost.title ?? jobPost.source_name ?? "Saved role"}
            </div>
            <p className="mt-3 text-sm leading-7 text-ink/64">
              {hasReadableJobText(jobPost)
                ? "Readable job text is available, so the generation pipeline can stay grounded."
                : "This role still needs readable job-description text before draft generation can begin."}
            </p>
          </div>
        </>
      }
      bandTone="dark"
    >
      <div className="grid gap-6 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)]">
        <div
          id="generate-options"
          ref={optionsPanelRef}
          className="rounded-[2rem] border border-white/12 bg-white/[0.06] p-6 backdrop-blur-sm scroll-mt-28"
        >
          <div className="text-xs uppercase tracking-[0.22em] text-white/58">Output selection</div>
          <div className="mt-5 grid gap-4">
            {[
              {
                docType: "resume" as DocumentType,
                checked: resumeEnabled,
                setChecked: setResumeEnabled,
                title: "Resume draft",
                copy: "A tailored resume grounded in the most relevant fragments from the candidate profile.",
              },
              {
                docType: "cover_letter" as DocumentType,
                checked: coverLetterEnabled,
                setChecked: setCoverLetterEnabled,
                title: "Cover letter",
                copy: "A supporting narrative that explains fit with evidence-backed positioning.",
              },
            ].map((option) => (
              <button
                key={option.docType}
                type="button"
                onClick={() => option.setChecked((current) => !current)}
                className={`rounded-[1.6rem] border p-5 text-left transition ${
                  option.checked
                    ? "border-white/18 bg-white/[0.12]"
                    : "border-white/10 bg-white/[0.04] hover:bg-white/[0.08]"
                }`}
              >
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="font-medium text-white">{option.title}</div>
                    <div className="mt-2 text-sm leading-6 text-white/70">{option.copy}</div>
                  </div>
                  <div
                    className={`flex h-7 w-12 items-center rounded-full p-1 transition ${
                      option.checked ? "bg-moss" : "bg-white/14"
                    }`}
                  >
                    <div
                      className={`h-5 w-5 rounded-full bg-white transition ${
                        option.checked ? "translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </div>
                </div>
              </button>
            ))}
          </div>

          <div className="mt-6 rounded-[1.5rem] border border-white/10 bg-white/[0.05] p-4 text-sm leading-7 text-white/72">
            Clicking the generation button will keep you on this page while the progress bar moves
            through queueing, JD extraction, evidence matching, drafting, and validation.
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              disabled={
                startingRun ||
                !hasReadableJobText(jobPost) ||
                (!resumeEnabled && !coverLetterEnabled)
              }
              onClick={() => void handleGenerateDrafts()}
              className="inline-flex items-center justify-center gap-2 rounded-full bg-white px-6 py-3 font-medium text-ink transition hover:bg-[#f4ede2] disabled:opacity-50"
            >
              {startingRun ? <Spinner /> : null}
              {startingRun ? "Starting generation..." : "Generate grounded drafts"}
            </button>
            <button
              type="button"
              onClick={() => router.push(buildJobHref(profileId))}
              className="rounded-full border border-white/14 bg-white/[0.06] px-6 py-3 font-medium text-white transition hover:border-white/24 hover:bg-white/[0.12]"
            >
              Back to role input
            </button>
          </div>
        </div>

        <div className="rounded-[2rem] border border-white/12 bg-white/[0.06] p-6 backdrop-blur-sm">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="text-xs uppercase tracking-[0.22em] text-white/58">
                Pipeline progress
              </div>
              <h2 className="mt-3 font-display text-3xl text-white">
                {tailoringRun ? progressCopy.title : "Ready to generate"}
              </h2>
              <p className="mt-3 max-w-2xl text-sm leading-7 text-white/72">
                {tailoringRun
                  ? progressCopy.detail
                  : "Once you start the run, this page shows each stage of the pipeline and automatically moves to the preview page when the drafts are ready."}
              </p>
            </div>
            <div className="rounded-full border border-white/12 bg-white/[0.05] px-4 py-2 text-xs uppercase tracking-[0.16em] text-white/64">
              {tailoringRun ? tailoringRun.status.replaceAll("_", " ") : "not started"}
            </div>
          </div>

          <div className="mt-6 rounded-full bg-white/10 p-1">
            <div
              className="h-3 rounded-full bg-[linear-gradient(90deg,#f29e4c_0%,#34b3a0_55%,#7ad7cb_100%)] transition-all duration-700"
              style={{ width: `${Math.max(progressPercentage, tailoringRun ? 8 : 0)}%` }}
            />
          </div>

          <div className="mt-3 flex items-center justify-between text-sm text-white/68">
            <span>{tailoringRun ? `${progressPercentage}% complete` : "Waiting to start"}</span>
            <span>
              {tailoringRun ? `${tailoringRun.draft_documents.length} drafts in progress` : "No run yet"}
            </span>
          </div>

          {tailoringRun?.error_message ? (
            <div className="mt-5 rounded-[1.5rem] border border-red-300/40 bg-red-500/10 p-4 text-sm leading-7 text-red-100">
              {tailoringRun.error_message}
            </div>
          ) : null}

          <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {RUN_PHASES.map((phase) => {
              const reached =
                tailoringRun &&
                TAILORING_STATUS_RANK[tailoringRun.status] >= TAILORING_STATUS_RANK[phase.id];
              const isActive = tailoringRun?.status === phase.id;
              return (
                <div
                  key={phase.id}
                  className={`rounded-[1.4rem] border p-4 ${
                    reached ? "border-white/16 bg-white/[0.08]" : "border-white/8 bg-white/[0.03]"
                  } ${isActive ? "border-clay/60 bg-clay/20" : ""}`}
                >
                  <div className="text-sm font-medium text-white">{phase.label}</div>
                  <div className="mt-2 text-xs uppercase tracking-[0.18em] text-white/48">
                    {reached ? (isActive ? "In progress" : "Reached") : "Pending"}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            <MetricTile
              label="Coverage"
              value={
                tailoringRun?.coverage_score != null ? `${tailoringRun.coverage_score}%` : "Pending"
              }
              accent="text-emerald-200"
              tone="dark"
            />
            <MetricTile
              label="Missing Skills"
              value={String(tailoringRun?.missing_skills.length ?? 0)}
              accent="text-amber-200"
              tone="dark"
            />
            <MetricTile
              label="Drafts"
              value={String(tailoringRun?.draft_documents.length ?? 0)}
              accent="text-white"
              tone="dark"
            />
          </div>
        </div>
      </div>
    </WorkflowPageShell>
  );
}
