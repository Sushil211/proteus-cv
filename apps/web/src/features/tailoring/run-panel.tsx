"use client";

import { useState } from "react";

import { Panel } from "@/components/panel";
import { Spinner } from "@/components/spinner";
import { StatusBadge } from "@/components/status-badge";
import { useToast } from "@/components/toast-provider";
import { createTailoringRun } from "@/services/api.jobs";
import type { DocumentType, JobPostResponse, ProfileDetailResponse, TailoringRunResponse } from "@/types/api";

export function RunPanel({
  profile,
  jobPost,
  onCreated,
}: {
  profile: ProfileDetailResponse | null;
  jobPost: JobPostResponse | null;
  onCreated: (run: TailoringRunResponse) => void;
}) {
  const { pushToast } = useToast();
  const [resumeEnabled, setResumeEnabled] = useState(true);
  const [coverLetterEnabled, setCoverLetterEnabled] = useState(true);
  const [loading, setLoading] = useState(false);

  async function handleRun() {
    if (!profile || !jobPost) {
      pushToast("Create a profile and a job post first.", "error");
      return;
    }
    if (!jobPost.extracted_text) {
      pushToast("This job post still needs readable JD text before tailoring can run.", "error");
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
      pushToast("Select at least one output document.", "error");
      return;
    }
    setLoading(true);
    try {
      const run = await createTailoringRun({
        profile_id: profile.id,
        job_post_id: jobPost.id,
        doc_types: docTypes,
      });
      onCreated(run);
      pushToast("Tailoring run submitted.", "success");
    } catch (error) {
      pushToast(error instanceof Error ? error.message : "Could not start tailoring.", "error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Panel eyebrow="Tailoring" title="Generate grounded drafts">
      <div className="space-y-4">
        <div className="rounded-3xl border border-black/10 bg-paper/80 p-4 text-sm text-ink/75">
          <div>Profile: {profile?.title ?? "Not selected"}</div>
          <div>Job: {jobPost?.title ?? jobPost?.source_name ?? "Not created"}</div>
        </div>

        <label className="flex items-center gap-3">
          <input
            type="checkbox"
            checked={resumeEnabled}
            onChange={(event) => setResumeEnabled(event.target.checked)}
          />
          <span>Resume draft</span>
        </label>
        <label className="flex items-center gap-3">
          <input
            type="checkbox"
            checked={coverLetterEnabled}
            onChange={(event) => setCoverLetterEnabled(event.target.checked)}
          />
          <span>Cover letter draft</span>
        </label>

        <button
          type="button"
          onClick={() => void handleRun()}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-full bg-ink px-5 py-3 font-medium text-white disabled:opacity-50"
        >
          {loading ? <Spinner /> : null}
          {loading ? "Starting..." : "Start tailoring run"}
        </button>

        {profile ? <StatusBadge label={`profile v${profile.version}`} /> : null}
      </div>
    </Panel>
  );
}
