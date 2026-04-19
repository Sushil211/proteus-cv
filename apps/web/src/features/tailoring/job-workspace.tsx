"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Spinner } from "@/components/spinner";
import { useToast } from "@/components/toast-provider";
import { createJobPost, listJobPosts } from "@/services/api.jobs";
import { getProfile } from "@/services/api.profiles";
import type { JobPostResponse, ProfileDetailResponse } from "@/types/api";

import {
  FLOW_STEPS,
  MetricTile,
  WorkflowPageShell,
  buildGenerateHref,
  buildUploadHref,
  hasReadableJobText,
  snippet,
} from "./workflow-shared";

const JD_NOISE_LINES = new Set([
  "share",
  "link",
  "copy link",
  "email",
  "email a friend",
  "corporate_fare",
  "place",
  "bar_chart",
  "apply",
]);

const JOB_SECTION_TITLES: Record<string, string> = {
  "about the job": "About the role",
  "about the role": "About the role",
  "about us": "About the company",
  "about the company": "About the company",
  responsibilities: "Responsibilities",
  "key responsibilities": "Responsibilities",
  "what you'll do": "Responsibilities",
  "what you will do": "Responsibilities",
  qualifications: "Qualifications",
  requirements: "Requirements",
  "minimum qualifications": "Minimum qualifications",
  "preferred qualifications": "Preferred qualifications",
  "what we're looking for": "What we're looking for",
  "ideal candidate": "Ideal candidate",
  benefits: "Benefits",
  perks: "Benefits",
  compensation: "Compensation",
};

const DOMAIN_RULES = [
  {
    label: "Engineering",
    keywords: [
      "engineer",
      "developer",
      "software",
      "frontend",
      "backend",
      "full stack",
      "platform",
      "mobile",
      "devops",
      "sre",
    ],
  },
  {
    label: "Data & AI",
    keywords: [
      "data",
      "machine learning",
      "ml ",
      "ai ",
      "analytics",
      "scientist",
      "research",
    ],
  },
  {
    label: "Design & UX",
    keywords: ["design", "designer", "ux", "ui", "product design", "visual design"],
  },
  {
    label: "Product",
    keywords: ["product manager", "product management", "product owner", "growth product"],
  },
  {
    label: "Marketing",
    keywords: ["marketing", "brand", "content", "seo", "demand generation"],
  },
  {
    label: "Sales",
    keywords: ["sales", "account executive", "business development", "revenue"],
  },
  {
    label: "Customer Success",
    keywords: ["customer success", "support", "customer support", "implementation"],
  },
  {
    label: "Operations",
    keywords: ["operations", "program manager", "project manager", "supply chain"],
  },
  {
    label: "Finance",
    keywords: ["finance", "accounting", "fp&a", "controller", "analyst"],
  },
  {
    label: "People & Talent",
    keywords: ["recruit", "talent", "people ops", "hr", "human resources"],
  },
] as const;

type JobDescriptionSection = {
  title: string;
  items: string[];
};

type JobPreviewFact = {
  label: string;
  value: string;
};

type JobPreviewView = {
  facts: JobPreviewFact[];
  summary: string;
  sections: JobDescriptionSection[];
  fallbackParagraphs: string[];
};

function normalizeJobPreviewText(text: string) {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .filter((line) => !JD_NOISE_LINES.has(line.toLowerCase()));

  const formatted: string[] = [];
  for (const line of lines) {
    const previous = formatted.at(-1);
    if (previous === line) {
      continue;
    }
    if (
      /^(about the job|about the role|about us|about the company|minimum qualifications:|preferred qualifications:|qualifications:|requirements:|responsibilities:|benefits:|perks:|compensation:)/i.test(
        line,
      ) &&
      formatted.length
    ) {
      formatted.push("");
    }
    formatted.push(line);
  }
  return formatted.join("\n");
}

function getSectionHeading(line: string) {
  const normalized = line.replace(/:+$/, "").trim().toLowerCase();
  return JOB_SECTION_TITLES[normalized] ?? null;
}

function splitSectionItems(sectionTitle: string, line: string) {
  const cleaned = line.trim();
  if (!cleaned) {
    return [];
  }
  if (/qualifications|requirements|responsibilities|benefits|candidate/i.test(sectionTitle)) {
    if (cleaned.startsWith("- ") || cleaned.startsWith("* ")) {
      return [cleaned.slice(2).trim()];
    }
    return cleaned
      .split(/(?<=[.;])\s+(?=[A-Z0-9])/)
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [cleaned];
}

function extractExperienceLabel(text: string) {
  const match = text.match(
    /(\d+\+?(?:\s*(?:-|to|–)\s*\d+\+?)?\s+(?:years?|yrs?)(?:\s+of)?\s+experience)/i,
  );
  return match?.[1]?.trim() ?? null;
}

function inferDomain(title: string, text: string) {
  const haystack = `${title} ${text}`.toLowerCase();
  const match = DOMAIN_RULES.find((rule) =>
    rule.keywords.some((keyword) => haystack.includes(keyword)),
  );
  return match?.label ?? null;
}

function inferSourceLabel(jobPost: JobPostResponse) {
  if (jobPost.source_name) {
    return jobPost.source_name;
  }
  if (!jobPost.source_url) {
    return null;
  }
  try {
    const hostname = new URL(jobPost.source_url).hostname.replace(/^www\./, "");
    return hostname;
  } catch {
    return null;
  }
}

function buildJobPreview(jobPost: JobPostResponse | null): JobPreviewView | null {
  if (!jobPost) {
    return null;
  }

  const previewText = normalizeJobPreviewText(jobPost.extracted_text ?? jobPost.jd_text ?? "");
  const lines = previewText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .filter((line) => line.toLowerCase() !== jobPost.title?.trim().toLowerCase());

  const introLines: string[] = [];
  const sections: JobDescriptionSection[] = [];
  let currentSection: JobDescriptionSection | null = null;

  for (const line of lines) {
    const heading = getSectionHeading(line);
    if (heading) {
      if (currentSection?.items.length) {
        sections.push(currentSection);
      }
      currentSection = { title: heading, items: [] };
      continue;
    }

    if (!currentSection) {
      introLines.push(line);
      continue;
    }

    currentSection.items.push(...splitSectionItems(currentSection.title, line));
  }

  if (currentSection?.items.length) {
    sections.push(currentSection);
  }

  const summary = introLines
    .filter((line) => line.length > 48)
    .slice(0, 3)
    .join(" ")
    .trim();

  const facts: JobPreviewFact[] = [];
  const company = jobPost.company_name?.trim();
  const domain = inferDomain(jobPost.title ?? "", previewText);
  const experience = extractExperienceLabel(previewText);
  const source = inferSourceLabel(jobPost);

  if (company) {
    facts.push({ label: "Company", value: company });
  }
  if (domain) {
    facts.push({ label: "Domain", value: domain });
  }
  if (experience) {
    facts.push({ label: "Experience", value: experience });
  }
  if (source) {
    facts.push({ label: "Source", value: source });
  }

  const fallbackParagraphs = previewText
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .slice(0, 5);

  return {
    facts,
    summary,
    sections,
    fallbackParagraphs,
  };
}

export function JobWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { pushToast } = useToast();

  const profileId = searchParams.get("profileId");
  const focusTarget = searchParams.get("focus");
  const intakePanelRef = useRef<HTMLDivElement | null>(null);

  const [selectedProfile, setSelectedProfile] = useState<ProfileDetailResponse | null>(null);
  const [jobPosts, setJobPosts] = useState<JobPostResponse[]>([]);
  const [jobPost, setJobPost] = useState<JobPostResponse | null>(null);
  const [sourceUrl, setSourceUrl] = useState("");
  const [jobText, setJobText] = useState("");
  const [bootstrapping, setBootstrapping] = useState(true);
  const [savingJobPost, setSavingJobPost] = useState(false);
  const jobPreview = useMemo(() => buildJobPreview(jobPost), [jobPost]);

  const loadWorkspace = useCallback(async () => {
    if (!profileId) {
      setBootstrapping(false);
      return;
    }

    setBootstrapping(true);
    try {
      const [profile, jobsResult] = await Promise.all([getProfile(profileId), listJobPosts()]);
      setSelectedProfile(profile);
      setJobPosts(jobsResult.items);
    } catch (error) {
      pushToast(
        error instanceof Error ? error.message : "Failed to load the job targeting step.",
        "error",
      );
    } finally {
      setBootstrapping(false);
    }
  }, [profileId, pushToast]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  useEffect(() => {
    if (bootstrapping || focusTarget !== "intake") {
      return;
    }

    const panel = intakePanelRef.current;
    if (!panel) {
      return;
    }

    let focusTimeout: number | undefined;
    const animationFrame = window.requestAnimationFrame(() => {
      panel.scrollIntoView({ behavior: "smooth", block: "start" });
      focusTimeout = window.setTimeout(() => {
        const targetField = panel.querySelector("input, textarea") as
          | HTMLInputElement
          | HTMLTextAreaElement
          | null;
        targetField?.focus({ preventScroll: true });
      }, 280);
    });

    return () => {
      window.cancelAnimationFrame(animationFrame);
      if (focusTimeout) {
        window.clearTimeout(focusTimeout);
      }
    };
  }, [bootstrapping, focusTarget]);

  async function handleSaveJobPost() {
    if (!profileId) {
      pushToast("Upload a CV before adding a target role.", "error");
      return;
    }
    if (!sourceUrl.trim() && !jobText.trim()) {
      pushToast("Paste a job URL or the raw job description first.", "error");
      return;
    }

    setSavingJobPost(true);
    try {
      const nextJobPost = await createJobPost({
        source_url: sourceUrl.trim() || undefined,
        jd_text: jobText.trim() || undefined,
      });

      setJobPost(nextJobPost);
      setJobPosts((current) => [nextJobPost, ...current.filter((job) => job.id !== nextJobPost.id)]);
      setSourceUrl(nextJobPost.source_url ?? "");
      setJobText(nextJobPost.jd_text ?? nextJobPost.extracted_text ?? "");

      if (hasReadableJobText(nextJobPost)) {
        router.push(buildGenerateHref(profileId, nextJobPost.id, null, { focus: "options" }), {
          scroll: false,
        });
        return;
      }

      pushToast(
        "The role was saved, but it still needs readable job-description text.",
        "info",
      );
    } catch (error) {
      pushToast(
        error instanceof Error ? error.message : "Could not save the target job description.",
        "error",
      );
    } finally {
      setSavingJobPost(false);
    }
  }

  function handleUseJobPost(nextJobPost: JobPostResponse) {
    setJobPost(nextJobPost);
    setSourceUrl(nextJobPost.source_url ?? "");
    setJobText(nextJobPost.jd_text ?? nextJobPost.extracted_text ?? "");
  }

  if (bootstrapping) {
    return (
      <div className="app-loading-shell flex min-h-screen items-center justify-center">
        <Spinner className="h-10 w-10" />
      </div>
    );
  }

  if (!profileId || !selectedProfile) {
    return (
      <WorkflowPageShell
        profile={null}
        pageLabel="Step 2"
        pageTitle="Target role input"
        currentStep="job"
        eyebrow="Proteus CV"
        title="Add a candidate CV first."
        description="This page needs an uploaded candidate profile before the role-targeting flow can continue."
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
          { id: FLOW_STEPS[1].id, state: "active" },
          { id: FLOW_STEPS[2].id, state: "idle" },
          { id: FLOW_STEPS[3].id, state: "idle" },
        ]}
        sideContent={null}
      >
        <div className="rounded-[2rem] border border-black/10 bg-white/82 p-8 text-sm leading-7 text-ink/66">
          Upload a resume on the first page. Once Proteus CV has a candidate profile, this step
          becomes the dedicated job URL or raw description intake page.
        </div>
      </WorkflowPageShell>
    );
  }

  return (
    <WorkflowPageShell
      profile={selectedProfile}
      pageLabel="Step 2"
      pageTitle="Target role input"
      currentStep="job"
      eyebrow="Target the role"
      title="Point the candidate profile at the specific job."
      description="This page is focused on one action: collect enough readable job description text for requirement extraction and grounding. Save the role here, then move straight into draft generation."
      metrics={
        <div className="grid gap-3 sm:grid-cols-3">
          <MetricTile
            label="Fragments"
            value={String(selectedProfile.fragments.length)}
            accent="text-moss"
          />
          <MetricTile
            label="Sources"
            value={String(selectedProfile.sources.length)}
          />
          <MetricTile
            label="Version"
            value={`v${selectedProfile.version}`}
            accent="text-clay"
          />
        </div>
      }
      navigationItems={[
        { id: FLOW_STEPS[0].id, state: "complete", href: buildUploadHref() },
        { id: FLOW_STEPS[1].id, state: "active" },
        {
          id: FLOW_STEPS[2].id,
          state: jobPost && hasReadableJobText(jobPost) ? "complete" : "idle",
          href:
            jobPost && hasReadableJobText(jobPost)
              ? buildGenerateHref(profileId, jobPost.id, null, { focus: "options" })
              : null,
        },
        { id: FLOW_STEPS[3].id, state: "idle" },
      ]}
      sideContent={
        <>
          <div className="app-panel-surface rounded-[1.8rem] p-5">
            <div className="text-xs uppercase tracking-[0.2em] text-ink/46">
              Candidate summary
            </div>
            <div className="mt-3 font-display text-2xl text-ink">{selectedProfile.title}</div>
            <p className="mt-3 text-sm leading-7 text-ink/64">
              {selectedProfile.summary
                ? snippet(selectedProfile.summary, 220)
                : "The candidate profile is ready. Add the role details here so Proteus CV can extract requirements and aim the draft generation stage correctly."}
            </p>
          </div>

          <div className="app-panel-surface rounded-[1.8rem] p-5">
            <div className="text-xs uppercase tracking-[0.2em] text-ink/46">
              Next page
            </div>
            <div className="mt-3 font-display text-2xl text-ink">Generate drafts</div>
            <p className="mt-3 text-sm leading-7 text-ink/64">
              Once the role is saved with readable JD text, the next page presents the resume and
              cover-letter options plus the live pipeline progress.
            </p>
          </div>
        </>
      }
      bandTone="tint"
    >
      <div className="space-y-6">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,0.96fr)_minmax(0,1.04fr)]">
          <div
            id="target-role-input"
            ref={intakePanelRef}
            className="self-start rounded-[2rem] border border-black/10 bg-white/82 p-6 scroll-mt-28"
          >
            <div className="text-xs uppercase tracking-[0.22em] text-ink/46">
              Target role input
            </div>
            <div className="mt-6 space-y-4">
              <label className="block">
                <span className="mb-2 block text-sm font-medium text-ink/68">Job URL</span>
                <input
                  value={sourceUrl}
                  onChange={(event) => setSourceUrl(event.target.value)}
                  placeholder="Paste a careers page, ATS listing, or company job URL"
                  className="w-full rounded-[1.4rem] border border-black/10 bg-white px-4 py-3 text-sm text-ink outline-none transition focus:border-moss/35"
                />
              </label>

              <div className="flex items-center gap-3">
                <div className="h-px flex-1 bg-black/10" />
                <div className="text-xs uppercase tracking-[0.2em] text-ink/42">or</div>
                <div className="h-px flex-1 bg-black/10" />
              </div>

              <label className="block">
                <span className="mb-2 block text-sm font-medium text-ink/68">
                  Raw job description
                </span>
                <textarea
                  value={jobText}
                  onChange={(event) => setJobText(event.target.value)}
                  placeholder="Paste the full job description here for the most reliable extraction and grounding."
                  className="min-h-72 w-full rounded-[1.6rem] border border-black/10 bg-white px-4 py-4 text-sm leading-7 text-ink outline-none transition focus:border-moss/35"
                />
              </label>

              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="button"
                  disabled={savingJobPost || (!sourceUrl.trim() && !jobText.trim())}
                  onClick={() => void handleSaveJobPost()}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-clay px-6 py-3 font-medium text-white transition hover:bg-ink disabled:opacity-50"
                >
                  {savingJobPost ? <Spinner /> : null}
                  {savingJobPost ? "Saving role..." : "Save job target"}
                </button>
                <button
                  type="button"
                  onClick={() => router.push(buildUploadHref())}
                  className="rounded-full border border-black/10 bg-white/80 px-6 py-3 font-medium text-ink transition hover:border-moss/30 hover:text-moss"
                >
                  Back to upload
                </button>
                {jobPost && hasReadableJobText(jobPost) ? (
                  <button
                    type="button"
                    onClick={() =>
                      router.push(
                        buildGenerateHref(profileId, jobPost.id, null, { focus: "options" }),
                        { scroll: false },
                      )
                    }
                    className="rounded-full border border-black/10 bg-paper/80 px-6 py-3 font-medium text-ink transition hover:border-clay/35 hover:text-clay"
                  >
                    Continue to generation
                  </button>
                ) : null}
              </div>
            </div>
          </div>

          <div className="app-panel-surface self-start rounded-[1.9rem] p-6">
            <div className="text-xs uppercase tracking-[0.2em] text-ink/46">Saved roles</div>
            <div className="mt-4 space-y-3">
              {jobPosts.length ? (
                jobPosts.slice(0, 5).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleUseJobPost(item)}
                    className={`app-metric-surface app-saved-role-item w-full rounded-[1.45rem] px-4 py-4 text-left transition ${
                      item.id === jobPost?.id ? "app-saved-role-item-active" : ""
                    }`}
                  >
                    <div className="font-medium text-ink">
                      {item.title ?? item.source_name ?? "Imported job target"}
                    </div>
                    <div className="mt-1 text-sm text-ink/60">
                      {item.company_name ?? item.source_name ?? "Manual input"} ·{" "}
                      {hasReadableJobText(item) ? "JD ready" : "needs raw text"}
                    </div>
                    <div className="mt-3 text-sm leading-6 text-ink/60">
                      {snippet(item.extracted_text ?? item.jd_text ?? "Saved role link", 180)}
                    </div>
                  </button>
                ))
              ) : (
                <div className="app-metric-surface rounded-[1.4rem] p-4 text-sm text-ink/64">
                  No saved job targets yet.
                </div>
              )}
            </div>
          </div>
        </div>

        {jobPost ? (
          <div className="app-panel-surface rounded-[1.9rem] p-6">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <div className="text-xs uppercase tracking-[0.22em] text-ink/46">
                  Imported role preview
                </div>
                <div className="mt-3 font-display text-3xl text-ink">
                  {jobPost.title ?? jobPost.source_name ?? "Saved role"}
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {jobPost.company_name ? (
                    <span className="app-summary-chip rounded-full border px-3 py-1 text-xs uppercase tracking-[0.14em] text-ink/60">
                      {jobPost.company_name}
                    </span>
                  ) : null}
                  <span className="app-summary-chip rounded-full border px-3 py-1 text-xs uppercase tracking-[0.14em] text-ink/60">
                    {hasReadableJobText(jobPost) ? "Readable JD ready" : "Needs raw text"}
                  </span>
                </div>
              </div>

              {jobPost.source_url ? (
                <a
                  href={jobPost.source_url}
                  target="_blank"
                  rel="noreferrer"
                  className="app-preview-doc-button inline-flex items-center rounded-full border px-4 py-2 text-sm font-medium transition"
                >
                  Open source listing
                </a>
              ) : null}
            </div>

            <div className="mt-6">
              {hasReadableJobText(jobPost) && jobPreview ? (
                <div className="space-y-6">
                  {jobPreview.facts.length ? (
                    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                      {jobPreview.facts.map((fact) => (
                        <div key={fact.label} className="app-metric-surface rounded-[1.3rem] p-4">
                          <div className="text-[11px] uppercase tracking-[0.18em] text-ink/46">
                            {fact.label}
                          </div>
                          <div className="mt-2 font-medium text-ink">{fact.value}</div>
                        </div>
                      ))}
                    </div>
                  ) : null}

                  {jobPreview.summary ? (
                    <div className="app-metric-surface rounded-[1.5rem] p-5">
                      <div className="text-xs uppercase tracking-[0.18em] text-ink/46">
                        Role overview
                      </div>
                      <p className="mt-3 max-w-4xl text-sm leading-7 text-ink/72">
                        {jobPreview.summary}
                      </p>
                    </div>
                  ) : null}

                  {jobPreview.sections.length ? (
                    <div className="grid gap-4 xl:grid-cols-2">
                      {jobPreview.sections.map((section) => (
                        <section
                          key={section.title}
                          className="app-metric-surface rounded-[1.5rem] p-5"
                        >
                          <div className="text-xs uppercase tracking-[0.18em] text-ink/46">
                            {section.title}
                          </div>
                          <ul className="mt-4 space-y-3">
                            {section.items.map((item) => (
                              <li
                                key={`${section.title}-${item}`}
                                className="flex gap-3 text-sm leading-7 text-ink/78"
                              >
                                <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-clay/70" />
                                <span>{item}</span>
                              </li>
                            ))}
                          </ul>
                        </section>
                      ))}
                    </div>
                  ) : (
                    <div className="app-metric-surface space-y-4 rounded-[1.5rem] p-5">
                      <div className="text-xs uppercase tracking-[0.18em] text-ink/46">
                        Description
                      </div>
                      {jobPreview.fallbackParagraphs.map((paragraph) => (
                        <p key={paragraph} className="text-sm leading-7 text-ink/72">
                          {paragraph}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-[1.6rem] border border-red-200 bg-red-50 p-5 text-sm leading-7 text-red-700">
                  This saved job still needs the raw description text before the generation page
                  can produce grounded drafts reliably.
                </div>
              )}
            </div>
          </div>
        ) : null}
      </div>
    </WorkflowPageShell>
  );
}
