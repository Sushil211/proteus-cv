"use client";

import { useState } from "react";

import { Panel } from "@/components/panel";
import { Spinner } from "@/components/spinner";
import { StatusBadge } from "@/components/status-badge";
import { useToast } from "@/components/toast-provider";
import { API_BASE_URL } from "@/lib/constants";
import { createExport } from "@/services/api.jobs";
import type { ExportArtifactResponse, TailoringRunResponse } from "@/types/api";

function artifactLabel(artifact: ExportArtifactResponse) {
  const docType = artifact.document_types[0] ?? "document";
  return docType === "cover_letter" ? "Cover letter PDF" : "Resume PDF";
}

export function ExportPanel({
  run,
  artifact,
  artifacts,
  onCreated,
}: {
  run: TailoringRunResponse | null;
  artifact: ExportArtifactResponse | null;
  artifacts: ExportArtifactResponse[];
  onCreated: (artifact: ExportArtifactResponse) => void;
}) {
  const { pushToast } = useToast();
  const [loading, setLoading] = useState(false);
  const downloadHref =
    artifact?.download_url && artifact.download_url.startsWith("http")
      ? artifact.download_url
      : artifact?.download_url
        ? `${API_BASE_URL}${artifact.download_url}`
        : null;

  async function handleExport() {
    if (!run) {
      pushToast("Generate and review drafts before exporting.", "error");
      return;
    }
    setLoading(true);
    try {
      const docTypes = Array.from(new Set(run.draft_documents.map((draft) => draft.doc_type)));
      const createdArtifacts = await Promise.all(
        docTypes.map((docType) =>
          createExport({
            tailoring_run_id: run.id,
            document_types: [docType],
          }),
        ),
      );
      createdArtifacts.forEach(onCreated);
      pushToast(
        `Created ${createdArtifacts.length} separate export file${createdArtifacts.length > 1 ? "s" : ""}.`,
        "success",
      );
    } catch (error) {
      pushToast(error instanceof Error ? error.message : "Could not export drafts.", "error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Panel eyebrow="Export" title="Separate resume and cover letter files">
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => void handleExport()}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-full bg-clay px-5 py-3 font-medium text-white disabled:opacity-50"
        >
          {loading ? <Spinner /> : null}
          {loading ? "Rendering..." : "Create export files"}
        </button>

        <div className="rounded-3xl border border-black/10 bg-paper/75 p-4">
          <div className="text-xs uppercase tracking-[0.18em] text-ink/55">Recent exports</div>
          <div className="mt-3 space-y-3">
            {artifacts.length ? (
              artifacts.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onCreated(item)}
                  className={`w-full rounded-2xl border p-3 text-left transition ${
                    artifact?.id === item.id
                      ? "border-clay bg-white"
                      : "border-black/10 bg-white/75"
                  }`}
                >
                  <div className="font-medium text-ink">{artifactLabel(item)}</div>
                  <div className="text-sm text-ink/70">
                    {item.template_version} · {item.status.replaceAll("_", " ")}
                  </div>
                </button>
              ))
            ) : (
              <p className="text-sm text-ink/70">No export artifacts yet.</p>
            )}
          </div>
        </div>

        {artifact ? (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <StatusBadge label={artifact.status} />
              <div className="text-sm font-medium text-ink">{artifactLabel(artifact)}</div>
              {downloadHref ? (
                <a
                  href={downloadHref}
                  className="rounded-full border border-black/10 bg-white/80 px-4 py-2 text-sm font-medium text-ink"
                >
                  Download PDF
                </a>
              ) : null}
            </div>
            {artifact.html_content ? (
              <iframe
                title="export-preview"
                srcDoc={artifact.html_content}
                className="h-[36rem] w-full rounded-[1.5rem] border border-black/10 bg-white"
              />
            ) : null}
            {artifact.error_message ? (
              <p className="text-sm text-red-700">{artifact.error_message}</p>
            ) : null}
          </div>
        ) : null}
      </div>
    </Panel>
  );
}
