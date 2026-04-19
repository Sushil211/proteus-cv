"use client";

import { useState } from "react";

import { Panel } from "@/components/panel";
import { Spinner } from "@/components/spinner";
import { useToast } from "@/components/toast-provider";
import { createJobPost } from "@/services/api.jobs";
import type { JobPostResponse } from "@/types/api";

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
  "about the job": "About the job",
  "minimum qualifications": "Minimum qualifications",
  "preferred qualifications": "Preferred qualifications",
  qualifications: "Qualifications",
  responsibilities: "Responsibilities",
  benefits: "Benefits",
};

type JobDescriptionSection = {
  title: string;
  items: string[];
};

function formatJobDescriptionText(text: string) {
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
      /^(about the job|minimum qualifications:|preferred qualifications:|qualifications:|responsibilities:)/i.test(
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
  if (
    /qualifications|responsibilities|benefits/i.test(sectionTitle) &&
    !cleaned.startsWith("- ")
  ) {
    return cleaned
      .split(/(?<=[.;])\s+(?=[A-Z0-9])/)
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [cleaned];
}

function buildJobDescriptionView(text: string, selectedTitle?: string | null) {
  const lines = formatJobDescriptionText(text)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .filter((line) => line.toLowerCase() !== selectedTitle?.trim().toLowerCase());

  const introLines: string[] = [];
  const sections: JobDescriptionSection[] = [];
  let currentSection: JobDescriptionSection | null = null;

  for (const line of lines) {
    const heading = getSectionHeading(line);
    if (heading) {
      if (currentSection) {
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

  if (currentSection) {
    sections.push(currentSection);
  }

  const metadata = introLines.filter((line) => line.length <= 72).slice(0, 4);
  const summary = introLines
    .filter((line) => !metadata.includes(line))
    .join(" ")
    .trim();

  return {
    metadata,
    summary,
    sections,
  };
}

export function JobPostPanel({
  jobPosts,
  selectedJobPostId,
  onJobPostsChange,
  onCreated,
}: {
  jobPosts: JobPostResponse[];
  selectedJobPostId: string | null;
  onJobPostsChange: (jobPosts: JobPostResponse[]) => void;
  onCreated: (jobPost: JobPostResponse) => void;
}) {
  const { pushToast } = useToast();
  const [sourceUrl, setSourceUrl] = useState("");
  const [jdText, setJdText] = useState("");
  const [saving, setSaving] = useState(false);
  const [expandedJobId, setExpandedJobId] = useState<string | null>(null);

  async function handleCreate() {
    if (!sourceUrl.trim() && !jdText.trim()) {
      pushToast("Provide a JD URL or paste raw job description text.", "error");
      return;
    }
    setSaving(true);
    try {
      const nextJobPost = await createJobPost({
        source_url: sourceUrl.trim() || undefined,
        jd_text: jdText.trim() || undefined,
      });
      onCreated(nextJobPost);
      onJobPostsChange([nextJobPost, ...jobPosts.filter((job) => job.id !== nextJobPost.id)]);
      pushToast("Job post saved.", "success");
      if (nextJobPost.metadata_json?.intake_status === "needs_manual_text") {
        pushToast("URL import needs manual text fallback for best results.", "info");
      }
    } catch (error) {
      pushToast(error instanceof Error ? error.message : "Failed to create job post.", "error");
    } finally {
      setSaving(false);
    }
  }

  const selectedJobPost = jobPosts.find((job) => job.id === selectedJobPostId) ?? null;
  const isExpanded = selectedJobPost ? expandedJobId === selectedJobPost.id : false;
  const displayedText = formatJobDescriptionText(
    selectedJobPost?.extracted_text ?? selectedJobPost?.jd_text ?? "",
  );
  const jobDescriptionView = buildJobDescriptionView(
    displayedText,
    selectedJobPost?.title ?? null,
  );

  return (
    <Panel eyebrow="Job Description" title="Target role input">
      <div className="grid gap-5 xl:grid-cols-[0.9fr_1.1fr]">
        <div className="space-y-4">
          <div className="rounded-[1.75rem] border border-black/10 bg-paper/72 p-5">
            <div className="text-xs uppercase tracking-[0.16em] text-ink/52">Import target job</div>
            <input
              className="mt-4 w-full rounded-2xl border border-black/10 bg-white/80 px-4 py-3"
              placeholder="Paste a Greenhouse, Lever, Ashby, Workable, or company careers URL"
              value={sourceUrl}
              onChange={(event) => setSourceUrl(event.target.value)}
            />
            <textarea
              className="mt-4 min-h-40 w-full rounded-2xl border border-black/10 bg-white/80 px-4 py-3"
              placeholder="Paste raw job description text here for a reliable fallback."
              value={jdText}
              onChange={(event) => setJdText(event.target.value)}
            />
            <button
              type="button"
              onClick={() => void handleCreate()}
              disabled={saving}
              className="mt-4 inline-flex items-center justify-center gap-2 rounded-full bg-clay px-5 py-3 font-medium text-white disabled:opacity-50"
            >
              {saving ? <Spinner /> : null}
              {saving ? "Saving..." : "Save job description"}
            </button>
          </div>

          <div className="rounded-[1.75rem] border border-black/10 bg-paper/72 p-5">
            <div className="text-xs uppercase tracking-[0.18em] text-ink/55">Saved job posts</div>
            <div className="mt-3 space-y-3">
              {jobPosts.length ? (
                jobPosts.map((job) => (
                  <button
                    key={job.id}
                    type="button"
                    onClick={() => onCreated(job)}
                    className={`w-full rounded-[1.4rem] border p-4 text-left transition ${
                      job.id === selectedJobPostId
                        ? "border-moss bg-white shadow-sm"
                        : "border-black/10 bg-white/78"
                    }`}
                  >
                    <div className="font-medium text-ink">{job.title ?? "Imported job post"}</div>
                    <div className="mt-1 text-sm text-ink/70">
                      {job.source_name ?? "Manual paste"} ·{" "}
                      {String(job.metadata_json?.intake_status ?? "saved").replaceAll("_", " ")}
                    </div>
                    {job.metadata_json?.scrape_error ? (
                      <div className="mt-2 text-sm text-red-700">
                        {String(job.metadata_json.scrape_error)}
                      </div>
                    ) : null}
                  </button>
                ))
              ) : (
                <p className="text-sm text-ink/70">No saved job posts yet.</p>
              )}
            </div>
          </div>
        </div>

        {selectedJobPost ? (
          <div className="rounded-[2rem] border border-black/10 bg-white/80 p-5 shadow-card">
            <div className="rounded-[1.75rem] bg-[radial-gradient(circle_at_top_left,_rgba(23,102,79,0.14),_transparent_55%),linear-gradient(135deg,_rgba(252,250,244,0.96),_rgba(255,255,255,0.92))] p-5">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="space-y-3">
                  <div className="text-xs uppercase tracking-[0.18em] text-ink/50">Imported role</div>
                  <div className="font-display text-3xl leading-tight text-ink">
                    {selectedJobPost.title ?? selectedJobPost.source_name ?? "Current job post"}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <span className="rounded-full border border-black/10 bg-white/80 px-3 py-1 text-xs font-medium uppercase tracking-[0.14em] text-ink/60">
                      {selectedJobPost.source_name ?? "Manual paste"}
                    </span>
                    <span className="rounded-full border border-moss/20 bg-moss/10 px-3 py-1 text-xs font-medium uppercase tracking-[0.14em] text-moss">
                      {String(selectedJobPost.metadata_json?.intake_status ?? "saved").replaceAll("_", " ")}
                    </span>
                  </div>
                </div>

                {selectedJobPost.source_url ? (
                  <a
                    href={selectedJobPost.source_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center rounded-full border border-black/10 bg-white/80 px-4 py-2 text-sm font-medium text-ink"
                  >
                    Job link
                  </a>
                ) : null}
              </div>

              {displayedText ? (
                <>
                  {jobDescriptionView.metadata.length ? (
                    <div className="mt-5 flex flex-wrap gap-2">
                      {jobDescriptionView.metadata.map((item) => (
                        <span
                          key={item}
                          className="rounded-full border border-black/10 bg-paper px-3 py-1 text-sm text-ink/70"
                        >
                          {item}
                        </span>
                      ))}
                    </div>
                  ) : null}

                  {jobDescriptionView.summary ? (
                    <p className="mt-5 max-w-4xl text-base leading-8 text-ink/72">
                      {jobDescriptionView.summary}
                    </p>
                  ) : null}

                  <div className="relative mt-6">
                    <div
                      className={`space-y-4 overflow-hidden transition-all ${
                        isExpanded ? "max-h-none" : "max-h-[28rem]"
                      }`}
                    >
                      {jobDescriptionView.sections.length ? (
                        jobDescriptionView.sections.map((section) => (
                          <section
                            key={section.title}
                            className="rounded-[1.5rem] border border-black/10 bg-white/78 p-4"
                          >
                            <div className="text-xs uppercase tracking-[0.18em] text-ink/48">
                              {section.title}
                            </div>
                            <ul className="mt-3 space-y-3 text-sm leading-7 text-ink/78">
                              {section.items.map((item) => (
                                <li key={`${section.title}-${item}`} className="flex gap-3">
                                  <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-clay/70" />
                                  <span>{item}</span>
                                </li>
                              ))}
                            </ul>
                          </section>
                        ))
                      ) : (
                        <div className="rounded-[1.5rem] border border-black/10 bg-white/78 p-4 text-sm leading-7 text-ink/76 whitespace-pre-wrap">
                          {displayedText}
                        </div>
                      )}
                    </div>

                    {!isExpanded && displayedText.length > 500 ? (
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#fbfaf6] via-[#fbfaf6]/85 to-transparent" />
                    ) : null}
                  </div>

                  {displayedText.length > 500 ? (
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedJobId((current) =>
                          current === selectedJobPost.id ? null : selectedJobPost.id,
                        )
                      }
                      className="mt-4 inline-flex items-center rounded-full border border-black/10 bg-white/85 px-4 py-2 text-sm font-medium text-ink"
                    >
                      {isExpanded ? "View less" : "View more"}
                    </button>
                  ) : null}
                </>
              ) : (
                <p className="mt-4 text-sm leading-7 text-red-700">
                  This URL needs manual JD text fallback before tailoring can run reliably.
                </p>
              )}
            </div>
          </div>
        ) : (
          <div className="rounded-[2rem] border border-black/10 bg-paper/58 p-8 text-sm leading-7 text-ink/68">
            Select a saved job post to preview the imported description here.
          </div>
        )}
      </div>
    </Panel>
  );
}
