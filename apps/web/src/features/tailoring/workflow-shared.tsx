"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { AppTopBar } from "@/components/app-topbar";
import { AnimatedBackdrop } from "@/components/animated-backdrop";
import type {
  DocumentType,
  ExportArtifactResponse,
  JobPostResponse,
  ProfileDetailResponse,
  ProfileResponse,
  TailoringRunStatus,
} from "@/types/api";

export type FlowStep = "upload" | "job" | "drafts" | "results";
export type StepVisualState = "active" | "complete" | "idle";

type ProfileLike = ProfileResponse | ProfileDetailResponse | null;

export const FLOW_STEPS: Array<{
  id: FlowStep;
  label: string;
  detail: string;
}> = [
  {
    id: "upload",
    label: "Upload CV",
    detail: "Turn one resume into reusable career evidence.",
  },
  {
    id: "job",
    label: "Add Job",
    detail: "Point Proteus CV at the role you want to target.",
  },
  {
    id: "drafts",
    label: "Generate",
    detail: "Ground resume and cover-letter drafts in real evidence.",
  },
  {
    id: "results",
    label: "Preview",
    detail: "Review polished web previews and download final files.",
  },
];

export const RUN_STATUS_COPY: Record<TailoringRunStatus, { title: string; detail: string }> = {
  queued: {
    title: "Queueing your application pack",
    detail: "We are preparing the candidate profile and job target for grounding.",
  },
  extracting_jd: {
    title: "Reading the role",
    detail: "Proteus CV is extracting the company’s raw job requirements.",
  },
  normalizing_jd: {
    title: "Structuring the brief",
    detail: "The job description is being organized into a usable requirement set.",
  },
  matching_evidence: {
    title: "Grounding against your background",
    detail: "We are matching the role with the most relevant evidence fragments from the CV.",
  },
  generating_drafts: {
    title: "Writing grounded drafts",
    detail: "Resume and cover-letter drafts are being composed from the matched evidence.",
  },
  validating: {
    title: "Checking claims and coverage",
    detail: "We are validating whether the draft stays aligned with the source evidence.",
  },
  review_ready: {
    title: "Drafts are ready",
    detail: "The grounded documents are complete and the preview package is being assembled.",
  },
  failed: {
    title: "Generation needs attention",
    detail: "The pipeline hit an issue before the tailored documents were completed.",
  },
};

export const RUN_PHASES: Array<{
  id: TailoringRunStatus;
  label: string;
}> = [
  { id: "queued", label: "Queued" },
  { id: "extracting_jd", label: "Read role" },
  { id: "normalizing_jd", label: "Structure brief" },
  { id: "matching_evidence", label: "Match evidence" },
  { id: "generating_drafts", label: "Write drafts" },
  { id: "validating", label: "Validate" },
  { id: "review_ready", label: "Ready" },
];

export const TAILORING_STATUS_RANK: Record<TailoringRunStatus, number> = {
  queued: 0,
  extracting_jd: 1,
  normalizing_jd: 2,
  matching_evidence: 3,
  generating_drafts: 4,
  validating: 5,
  review_ready: 6,
  failed: 6,
};

export const EXPORT_TERMINAL_STATUSES = new Set(["completed", "failed"]);

export function cn(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(" ");
}

export function humanizeFilename(value: string) {
  const trimmed = value.replace(/\.[^.]+$/, "").replace(/\b(cv|resume)\b/gi, "").trim();
  const cleaned = trimmed.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  const fallback = cleaned || "Candidate profile";
  return fallback.replace(/\b\w/g, (char) => char.toUpperCase());
}

export function hasReadableJobText(jobPost: JobPostResponse | null) {
  return Boolean(jobPost?.extracted_text || jobPost?.jd_text);
}

export function formatDocType(docType: DocumentType) {
  return docType === "cover_letter" ? "Cover letter" : "Resume";
}

export function snippet(text: string, length = 260) {
  if (text.length <= length) {
    return text;
  }
  return `${text.slice(0, length).trim()}...`;
}

export function mergeProfiles(current: ProfileResponse[], incoming: ProfileResponse) {
  return [incoming, ...current.filter((profile) => profile.id !== incoming.id)];
}

export function mergeArtifacts(
  current: ExportArtifactResponse[],
  incoming: ExportArtifactResponse[],
) {
  const merged = new Map<string, ExportArtifactResponse>();
  [...incoming, ...current].forEach((artifact) => {
    merged.set(artifact.id, artifact);
  });
  return Array.from(merged.values()).sort(
    (left, right) => Date.parse(right.created_at) - Date.parse(left.created_at),
  );
}

export function latestArtifactsForRun(
  artifacts: ExportArtifactResponse[],
  tailoringRunId: string,
  docTypes: DocumentType[],
) {
  const docTypeSet = new Set(docTypes);
  const byType = new Map<DocumentType, ExportArtifactResponse>();
  artifacts.forEach((artifact) => {
    if (artifact.tailoring_run_id !== tailoringRunId) {
      return;
    }
    const docType = artifact.document_types[0];
    if (!docType || !docTypeSet.has(docType) || byType.has(docType)) {
      return;
    }
    byType.set(docType, artifact);
  });
  return docTypes
    .map((docType) => byType.get(docType))
    .filter((artifact): artifact is ExportArtifactResponse => Boolean(artifact));
}

export function formatRelativeDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
  }).format(new Date(value));
}

function buildHref(pathname: string, params: Record<string, string | null | undefined>) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value) {
      search.set(key, value);
    }
  });
  const query = search.toString();
  return query ? `${pathname}?${query}` : pathname;
}

export function buildUploadHref() {
  return "/";
}

export function buildJobHref(
  profileId: string,
  options?: {
    focus?: "intake" | null;
  },
) {
  return buildHref("/workflow/job", { profileId, focus: options?.focus });
}

export function buildGenerateHref(
  profileId: string,
  jobPostId: string,
  runId?: string | null,
  options?: {
    focus?: "options" | null;
  },
) {
  return buildHref("/workflow/generate", { profileId, jobPostId, runId, focus: options?.focus });
}

export function buildResultsHref(
  runId: string,
  options?: {
    focus?: "preview" | null;
  },
) {
  return buildHref("/workflow/results", { runId, focus: options?.focus });
}

export function MetricTile({
  label,
  value,
  accent = "text-ink",
  tone = "light",
}: {
  label: string;
  value: string;
  accent?: string;
  tone?: "light" | "dark";
}) {
  return (
    <div
      className={cn(
        "app-metric-surface rounded-[1.35rem] border px-4 py-4",
        tone === "dark" && "border-white/12 bg-white/[0.08]",
      )}
    >
      <div className={cn("text-2xl font-semibold", accent)}>{value}</div>
      <div
        className={cn(
          "mt-1 text-xs uppercase tracking-[0.18em]",
          tone === "dark" ? "text-white/58" : "text-ink/50",
        )}
      >
        {label}
      </div>
    </div>
  );
}

export type WorkflowNavItem = {
  id: FlowStep;
  state: StepVisualState;
  href?: string | null;
};

function StepRailItem({
  index,
  item,
}: {
  index: number;
  item: WorkflowNavItem;
}) {
  const step = FLOW_STEPS.find((entry) => entry.id === item.id) ?? FLOW_STEPS[index];
  const className = cn(
    "app-step-item flex w-full items-start gap-4 rounded-[1.4rem] border px-4 py-4 text-left transition",
    item.state === "active" && "app-step-item-active",
    item.state === "complete" && "app-step-item-complete",
    item.state === "idle" && "app-step-item-idle",
  );
  const content = (
    <>
      <span
        className={cn(
          "app-step-item-index mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold",
          item.state === "complete" && "app-step-item-index-complete",
          item.state === "active" && "app-step-item-index-active",
          item.state === "idle" && "app-step-item-index-idle",
        )}
      >
        {index + 1}
      </span>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <div className="font-medium text-ink">{step.label}</div>
          <div className="text-[11px] uppercase tracking-[0.16em] text-ink/44">
            {item.state === "complete"
              ? "Ready"
              : item.state === "active"
                ? "Active"
                : "Waiting"}
          </div>
        </div>
        <div className="mt-2 text-sm leading-6 text-ink/64">{step.detail}</div>
      </div>
    </>
  );

  if (item.href && item.state !== "idle") {
    return (
      <Link href={item.href} className={className}>
        {content}
      </Link>
    );
  }

  return <div className={className}>{content}</div>;
}

export function WorkflowPageShell({
  profile,
  pageLabel,
  pageTitle,
  currentStep,
  eyebrow,
  title,
  description,
  actions,
  metrics,
  navigationItems,
  sideContent,
  secondaryHref,
  secondaryLabel,
  bandTone = "light",
  children,
}: {
  profile: ProfileLike;
  pageLabel: string;
  pageTitle: string;
  currentStep: FlowStep;
  eyebrow: string;
  title: ReactNode;
  description: string;
  actions?: ReactNode;
  metrics?: ReactNode;
  navigationItems: WorkflowNavItem[];
  sideContent?: ReactNode;
  secondaryHref?: string;
  secondaryLabel?: string;
  bandTone?: "light" | "tint" | "dark";
  children: ReactNode;
}) {
  const currentStepMeta = FLOW_STEPS.find((step) => step.id === currentStep) ?? FLOW_STEPS[0];

  return (
    <main className="relative min-h-screen overflow-hidden">
      <AnimatedBackdrop />

      <div className="relative z-10">
        <div className="mx-auto max-w-7xl px-4 pt-4 sm:px-6 lg:px-8 lg:pt-6">
          <AppTopBar
            pageLabel={pageLabel}
            pageTitle={pageTitle}
            profile={profile}
            secondaryHref={secondaryHref}
            secondaryLabel={secondaryLabel}
          />
        </div>

        <section className="app-workflow-hero border-b border-black/10">
          <div className="mx-auto grid max-w-7xl gap-12 px-4 py-12 sm:px-6 lg:grid-cols-[minmax(0,1.02fr)_minmax(0,0.98fr)] lg:px-8 lg:py-16">
            <div className="max-w-3xl">
              <div className="app-workflow-hero-eyebrow text-xs uppercase tracking-[0.28em]">
                {eyebrow}
              </div>
              <h1 className="app-workflow-hero-title mt-5 font-display text-5xl leading-[1.02] sm:text-6xl lg:text-7xl">
                {title}
              </h1>
              <p className="app-workflow-hero-description mt-6 max-w-2xl text-base leading-8 sm:text-lg">
                {description}
              </p>

              {actions ? <div className="mt-8 flex flex-wrap gap-3">{actions}</div> : null}
              {metrics ? <div className="mt-10">{metrics}</div> : null}
            </div>

            <div className="space-y-6">
              <div className="app-hero-surface rounded-[2rem] p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs uppercase tracking-[0.22em] text-ink/46">
                      Workflow rhythm
                    </div>
                    <div className="mt-2 font-medium text-ink">
                      Current stage: {currentStepMeta.label}
                    </div>
                  </div>
                  <div className="app-workflow-detail-pill rounded-full border px-4 py-2 text-xs uppercase tracking-[0.18em] text-ink/60">
                    {currentStepMeta.detail}
                  </div>
                </div>

                <div className="mt-6 space-y-3">
                  {navigationItems.map((item, index) => (
                    <StepRailItem key={item.id} index={index} item={item} />
                  ))}
                </div>
              </div>

              {sideContent}
            </div>
          </div>
        </section>

        <section
          className={cn(
            "app-workflow-band",
            bandTone === "light" && "app-workflow-band-light",
            bandTone === "tint" && "app-workflow-band-tint",
            bandTone === "dark" && "app-workflow-band-dark",
          )}
        >
          <div className="app-workflow-band-inner mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
            {children}
          </div>
        </section>
      </div>
    </main>
  );
}
