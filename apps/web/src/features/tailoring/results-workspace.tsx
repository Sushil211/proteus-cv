"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { MarkdownPreview } from "@/components/markdown-preview";
import { Spinner } from "@/components/spinner";
import { useToast } from "@/components/toast-provider";
import { useJobStatus } from "@/hooks/use-job-status";
import { API_BASE_URL } from "@/lib/constants";
import { createExport, getExport, getJobPost, getTailoringRun, listExports } from "@/services/api.jobs";
import { getProfile } from "@/services/api.profiles";
import type {
  DocumentType,
  ExportArtifactResponse,
  JobPostResponse,
  ProfileDetailResponse,
  TailoringRunResponse,
} from "@/types/api";

import {
  EXPORT_TERMINAL_STATUSES,
  FLOW_STEPS,
  MetricTile,
  RUN_STATUS_COPY,
  WorkflowPageShell,
  buildGenerateHref,
  buildJobHref,
  buildResultsHref,
  buildUploadHref,
  formatDocType,
  latestArtifactsForRun,
  mergeArtifacts,
} from "./workflow-shared";

export function ResultsWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { pushToast } = useToast();
  const exportRequestKeyRef = useRef<string | null>(null);
  const previewPanelRef = useRef<HTMLDivElement | null>(null);

  const runId = searchParams.get("runId");
  const focusTarget = searchParams.get("focus");

  const [selectedProfile, setSelectedProfile] = useState<ProfileDetailResponse | null>(null);
  const [jobPost, setJobPost] = useState<JobPostResponse | null>(null);
  const [tailoringRun, setTailoringRun] = useState<TailoringRunResponse | null>(null);
  const [exportArtifacts, setExportArtifacts] = useState<ExportArtifactResponse[]>([]);
  const [bootstrapping, setBootstrapping] = useState(true);
  const [exportingOutputs, setExportingOutputs] = useState(false);
  const [activePreviewDocType, setActivePreviewDocType] = useState<DocumentType>("resume");

  const { run, error: pollingError } = useJobStatus(runId);

  const loadWorkspace = useCallback(async () => {
    if (!runId) {
      setBootstrapping(false);
      return;
    }

    setBootstrapping(true);
    try {
      const existingRun = await getTailoringRun(runId);
      const [profile, role, exportsResult] = await Promise.all([
        getProfile(existingRun.profile_id),
        getJobPost(existingRun.job_post_id),
        listExports(),
      ]);

      setSelectedProfile(profile);
      setJobPost(role);
      setTailoringRun(existingRun);
      setExportArtifacts(exportsResult.items);
    } catch (error) {
      pushToast(
        error instanceof Error ? error.message : "Failed to load the preview step.",
        "error",
      );
    } finally {
      setBootstrapping(false);
    }
  }, [pushToast, runId]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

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

  const currentRunDocTypes = useMemo(() => {
    if (!tailoringRun) {
      return [] as DocumentType[];
    }
    const docTypes = tailoringRun.draft_documents.map((draft) => draft.doc_type);
    return Array.from(new Set(docTypes));
  }, [tailoringRun]);

  const currentRunArtifacts = useMemo(() => {
    if (!tailoringRun) {
      return [] as ExportArtifactResponse[];
    }
    return latestArtifactsForRun(exportArtifacts, tailoringRun.id, currentRunDocTypes);
  }, [currentRunDocTypes, exportArtifacts, tailoringRun]);

  const activePreviewArtifact = useMemo(
    () =>
      currentRunArtifacts.find(
        (artifact) => artifact.document_types[0] === activePreviewDocType,
      ) ?? null,
    [activePreviewDocType, currentRunArtifacts],
  );

  const activeDraft = useMemo(
    () =>
      tailoringRun?.draft_documents.find((draft) => draft.doc_type === activePreviewDocType) ??
      tailoringRun?.draft_documents[0] ??
      null,
    [activePreviewDocType, tailoringRun],
  );

  const previewDownloadHref =
    activePreviewArtifact?.download_url && activePreviewArtifact.download_url.startsWith("http")
      ? activePreviewArtifact.download_url
      : activePreviewArtifact?.download_url
        ? `${API_BASE_URL}${activePreviewArtifact.download_url}`
        : null;

  const completedPreviewCount = currentRunArtifacts.filter(
    (artifact) => artifact.status === "completed",
  ).length;
  const progressCopy = RUN_STATUS_COPY[tailoringRun?.status ?? "queued"];
  const progressPercentage = tailoringRun?.progress_percentage ?? 0;

  useEffect(() => {
    if (!currentRunDocTypes.length) {
      return;
    }
    if (!currentRunDocTypes.includes(activePreviewDocType)) {
      setActivePreviewDocType(currentRunDocTypes[0]);
    }
  }, [activePreviewDocType, currentRunDocTypes]);

  useEffect(() => {
    const pendingArtifacts = currentRunArtifacts.filter(
      (artifact) => !EXPORT_TERMINAL_STATUSES.has(artifact.status),
    );
    if (!pendingArtifacts.length) {
      return;
    }

    let active = true;
    const timeout = window.setTimeout(async () => {
      try {
        const refreshed = await Promise.all(
          pendingArtifacts.map((artifact) => getExport(artifact.id)),
        );
        if (!active) {
          return;
        }
        setExportArtifacts((current) => mergeArtifacts(current, refreshed));
      } catch (error) {
        if (!active) {
          return;
        }
        pushToast(
          error instanceof Error ? error.message : "Failed to refresh export previews.",
          "error",
        );
      }
    }, 1500);

    return () => {
      active = false;
      window.clearTimeout(timeout);
    };
  }, [currentRunArtifacts, pushToast]);

  const ensureExports = useCallback(
    async (completedRun: TailoringRunResponse) => {
      const docTypes = Array.from(
        new Set(completedRun.draft_documents.map((draft) => draft.doc_type)),
      );
      if (!docTypes.length) {
        return;
      }

      const exportKey = `${completedRun.id}:${docTypes.join(",")}`;
      if (exportRequestKeyRef.current === exportKey) {
        return;
      }
      exportRequestKeyRef.current = exportKey;

      setExportingOutputs(true);
      try {
        const existingForRun = latestArtifactsForRun(exportArtifacts, completedRun.id, docTypes);
        const missingDocTypes = docTypes.filter(
          (docType) =>
            !existingForRun.some((artifact) => artifact.document_types[0] === docType),
        );

        let created: ExportArtifactResponse[] = [];
        if (missingDocTypes.length) {
          created = await Promise.all(
            missingDocTypes.map((docType) =>
              createExport({
                tailoring_run_id: completedRun.id,
                document_types: [docType],
              }),
            ),
          );
          setExportArtifacts((current) => mergeArtifacts(current, created));
        }

        setActivePreviewDocType(
          existingForRun[0]?.document_types[0] ??
            created[0]?.document_types[0] ??
            docTypes[0],
        );
      } catch (error) {
        exportRequestKeyRef.current = null;
        pushToast(
          error instanceof Error ? error.message : "Failed to create the preview package.",
          "error",
        );
      } finally {
        setExportingOutputs(false);
      }
    },
    [exportArtifacts, pushToast],
  );

  useEffect(() => {
    if (tailoringRun?.status === "review_ready") {
      void ensureExports(tailoringRun);
    }
  }, [ensureExports, tailoringRun]);

  useEffect(() => {
    if (bootstrapping || tailoringRun?.status !== "review_ready" || focusTarget !== "preview") {
      return;
    }

    const panel = previewPanelRef.current;
    if (!panel) {
      return;
    }

    let focusTimeout: number | undefined;
    const animationFrame = window.requestAnimationFrame(() => {
      panel.scrollIntoView({ behavior: "smooth", block: "start" });
      focusTimeout = window.setTimeout(() => {
        const targetButton = panel.querySelector("button, a") as HTMLElement | null;
        targetButton?.focus({ preventScroll: true });
      }, 280);
    });

    return () => {
      window.cancelAnimationFrame(animationFrame);
      if (focusTimeout) {
        window.clearTimeout(focusTimeout);
      }
    };
  }, [bootstrapping, focusTarget, tailoringRun?.status]);

  if (bootstrapping) {
    return (
      <div className="app-loading-shell flex min-h-screen items-center justify-center">
        <Spinner className="h-10 w-10" />
      </div>
    );
  }

  if (!runId || !tailoringRun) {
    return (
      <WorkflowPageShell
        profile={null}
        pageLabel="Step 4"
        pageTitle="Preview and export"
        currentStep="results"
        eyebrow="Proteus CV"
        title="Create a tailoring run before opening the preview page."
        description="This page needs a generated run so it can render the resume and cover-letter previews and offer downloads."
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
          { id: FLOW_STEPS[2].id, state: "complete" },
          { id: FLOW_STEPS[3].id, state: "active" },
        ]}
        sideContent={null}
      >
        <div className="rounded-[2rem] border border-black/10 bg-white/82 p-8 text-sm leading-7 text-ink/66">
          Finish the candidate upload, role input, and draft generation steps first. Once the run
          is ready, this page becomes the dedicated place for web previews and download actions.
        </div>
      </WorkflowPageShell>
    );
  }

  return (
    <WorkflowPageShell
      profile={selectedProfile}
      pageLabel="Step 4"
      pageTitle="Preview and export"
      currentStep="results"
      eyebrow="Review and export"
      title="Read the finished documents in the browser, then download them."
      description="This final page keeps the polished web preview, export actions, and grounding summary in one place so the output still feels tied to the evidence and validation data behind it."
      actions={
        <>
          {selectedProfile ? (
            <button
              type="button"
              onClick={() => router.push(buildJobHref(selectedProfile.id))}
              className="rounded-full border border-black/10 bg-white/80 px-6 py-3 font-medium text-ink transition hover:border-moss/30 hover:text-moss"
            >
              Tailor another role
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => router.push(buildUploadHref())}
            className="rounded-full border border-black/10 bg-paper/80 px-6 py-3 font-medium text-ink transition hover:border-clay/35 hover:text-clay"
          >
            Upload another CV
          </button>
        </>
      }
      metrics={
        <div className="grid gap-3 sm:grid-cols-3">
          <MetricTile
            label="Coverage"
            value={tailoringRun.coverage_score != null ? `${tailoringRun.coverage_score}%` : "—"}
            accent="text-moss"
          />
          <MetricTile
            label="Previews Ready"
            value={`${completedPreviewCount}/${currentRunDocTypes.length || 0}`}
            accent="text-clay"
          />
          <MetricTile
            label="Validation Findings"
            value={String(tailoringRun.validation_findings.length)}
          />
        </div>
      }
      navigationItems={[
        { id: FLOW_STEPS[0].id, state: "complete", href: buildUploadHref() },
        {
          id: FLOW_STEPS[1].id,
          state: "complete",
          href: selectedProfile ? buildJobHref(selectedProfile.id) : null,
        },
        {
          id: FLOW_STEPS[2].id,
          state: "complete",
          href:
            selectedProfile && jobPost
              ? buildGenerateHref(selectedProfile.id, jobPost.id, tailoringRun.id)
              : null,
        },
        {
          id: FLOW_STEPS[3].id,
          state: "active",
          href: buildResultsHref(tailoringRun.id, { focus: "preview" }),
        },
      ]}
      sideContent={
        <>
          <div className="app-panel-surface rounded-[1.8rem] p-5">
            <div className="text-xs uppercase tracking-[0.2em] text-ink/46">Candidate</div>
            <div className="mt-3 font-display text-2xl text-ink">
              {selectedProfile?.title ?? "Candidate profile"}
            </div>
            <p className="mt-3 text-sm leading-7 text-ink/64">
              {selectedProfile
                ? `${selectedProfile.fragments.length} evidence fragments supported this run.`
                : "This preview reflects the candidate profile selected earlier in the workflow."}
            </p>
          </div>
          <div className="app-panel-surface rounded-[1.8rem] p-5">
            <div className="text-xs uppercase tracking-[0.2em] text-ink/46">Target role</div>
            <div className="mt-3 font-display text-2xl text-ink">
              {jobPost?.title ?? jobPost?.source_name ?? "Saved role"}
            </div>
            <p className="mt-3 text-sm leading-7 text-ink/64">
              {jobPost?.company_name
                ? `Prepared for ${jobPost.company_name}.`
                : "This preview page is tied to the role that was saved and generated earlier in the flow."}
            </p>
          </div>
        </>
      }
    >
      {tailoringRun.status !== "review_ready" ? (
        <div className="rounded-[2rem] border border-black/10 bg-white/82 p-8">
          <div className="text-xs uppercase tracking-[0.22em] text-ink/46">Still preparing</div>
          <h2 className="mt-3 font-display text-3xl text-ink">{progressCopy.title}</h2>
          <p className="mt-3 max-w-2xl text-sm leading-7 text-ink/66">{progressCopy.detail}</p>

          <div className="mt-6 rounded-full bg-paper p-1">
            <div
              className="h-3 rounded-full bg-[linear-gradient(90deg,#f29e4c_0%,#34b3a0_55%,#7ad7cb_100%)] transition-all duration-700"
              style={{ width: `${Math.max(progressPercentage, 8)}%` }}
            />
          </div>
          <div className="mt-3 text-sm text-ink/62">{progressPercentage}% complete</div>
        </div>
      ) : (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,0.72fr)_minmax(0,0.28fr)]">
          <div
            id="preview-outputs"
            ref={previewPanelRef}
            className="app-panel-surface rounded-[2rem] p-6 scroll-mt-28"
          >
            <div>
              <div>
                <div className="text-xs uppercase tracking-[0.22em] text-ink/46">
                  Final outputs
                </div>
                <h2 className="mt-3 font-display text-3xl text-ink">
                  {completedPreviewCount === currentRunDocTypes.length && currentRunDocTypes.length
                    ? "Preview package ready"
                    : "Preparing final previews"}
                </h2>
                <p className="mt-3 text-sm leading-7 text-ink/66">
                  {completedPreviewCount} of {currentRunDocTypes.length} preview
                  {currentRunDocTypes.length === 1 ? "" : "s"} complete.
                </p>
              </div>
            </div>

            <div className="app-metric-surface mt-6 rounded-[1.7rem] p-3">
              {activePreviewArtifact?.status === "completed" &&
              activePreviewArtifact.html_content ? (
                <iframe
                  title={`${activePreviewDocType}-preview`}
                  srcDoc={activePreviewArtifact.html_content}
                  className="h-[52rem] w-full rounded-[1.35rem] border border-black/10 bg-white"
                />
              ) : activePreviewArtifact?.status === "failed" ? (
                <div className="flex min-h-[28rem] items-center justify-center rounded-[1.35rem] border border-red-300 bg-red-50 p-8 text-center text-sm leading-7 text-red-700">
                  {activePreviewArtifact.error_message ??
                    "This export preview could not be created."}
                </div>
              ) : (
                <div className="flex min-h-[28rem] flex-col items-center justify-center rounded-[1.35rem] border border-black/10 bg-white text-center text-ink/66">
                  {exportingOutputs ? <Spinner className="h-10 w-10" /> : null}
                  <div className="mt-4 text-lg font-medium text-ink">
                    Preparing the {formatDocType(activePreviewDocType).toLowerCase()} preview
                  </div>
                  <div className="mt-2 max-w-md text-sm leading-7 text-ink/62">
                    Rendering is still running. As soon as the HTML preview and PDF are ready,
                    they will appear here automatically.
                  </div>
                </div>
              )}
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-3">
                {currentRunDocTypes.map((docType) => {
                  const artifact = currentRunArtifacts.find(
                    (item) => item.document_types[0] === docType,
                  );
                  return (
                    <button
                      key={docType}
                      type="button"
                      onClick={() => setActivePreviewDocType(docType)}
                      className={`app-preview-doc-button ${
                        activePreviewDocType === docType ? "app-preview-doc-button-active" : ""
                      } rounded-full border px-4 py-2.5 text-sm font-medium transition`}
                    >
                      {formatDocType(docType)}
                      {artifact && artifact.status !== "completed"
                        ? ` · ${artifact.status.replaceAll("_", " ")}`
                        : ""}
                    </button>
                  );
                })}
              </div>

              {previewDownloadHref ? (
                <a
                  href={previewDownloadHref}
                  className="app-preview-download-button rounded-full border px-4 py-2.5 text-sm font-medium transition"
                >
                  Download {formatDocType(activePreviewDocType)}
                </a>
              ) : null}
            </div>
          </div>

          <div className="space-y-6">
            <div className="app-panel-surface rounded-[1.9rem] p-6">
              <div className="text-xs uppercase tracking-[0.22em] text-ink/46">
                Grounding summary
              </div>
              <div className="mt-4 grid gap-3">
                <MetricTile
                  label="Coverage"
                  value={
                    tailoringRun.coverage_score != null ? `${tailoringRun.coverage_score}%` : "—"
                  }
                  accent="text-moss"
                />
                <MetricTile
                  label="Draft Citations"
                  value={String(activeDraft?.citations.length ?? 0)}
                  accent="text-clay"
                />
                <MetricTile
                  label="Missing Skills"
                  value={String(tailoringRun.missing_skills.length)}
                />
              </div>

              <div className="mt-5">
                <div className="text-xs uppercase tracking-[0.18em] text-ink/44">
                  Missing skills
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {tailoringRun.missing_skills.length ? (
                    tailoringRun.missing_skills.slice(0, 8).map((skill) => (
                      <span
                        key={skill}
                        className="app-summary-chip rounded-full border px-3 py-1 text-xs uppercase tracking-[0.14em] text-ink/60"
                      >
                        {skill}
                      </span>
                    ))
                  ) : (
                    <div className="text-sm text-ink/64">
                      No uncovered skills surfaced in this run.
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="app-panel-surface rounded-[1.9rem] p-6">
              <div className="text-xs uppercase tracking-[0.22em] text-ink/46">Evidence notes</div>
              <div className="mt-4 space-y-3">
                {activeDraft?.citations.length ? (
                  activeDraft.citations.slice(0, 4).map((citation) => (
                    <div
                      key={citation.fragment_id}
                      className="app-metric-surface rounded-[1.35rem] p-4"
                    >
                      <div className="text-[11px] uppercase tracking-[0.16em] text-ink/46">
                        Fragment {citation.fragment_id.slice(0, 8)}
                      </div>
                      <div className="mt-2 text-sm leading-7 text-ink/66">
                        {citation.rationale}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="app-metric-surface rounded-[1.35rem] p-4 text-sm text-ink/64">
                    Citation details will appear here for the selected document.
                  </div>
                )}
              </div>

              <div className="mt-6 border-t border-black/10 pt-6">
                <div className="text-xs uppercase tracking-[0.18em] text-ink/44">
                  Draft snapshot
                </div>
                <div className="mt-4 max-h-[18rem] overflow-y-auto pr-2">
                  {activeDraft ? (
                    <MarkdownPreview content={activeDraft.body_markdown} />
                  ) : (
                    <div className="text-sm text-ink/64">
                      The generated draft will appear here once the preview is available.
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </WorkflowPageShell>
  );
}
