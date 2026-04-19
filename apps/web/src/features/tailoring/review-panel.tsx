"use client";

import { useEffect, useMemo, useState } from "react";

import { MarkdownPreview } from "@/components/markdown-preview";
import { Panel } from "@/components/panel";
import { Spinner } from "@/components/spinner";
import { StatusBadge } from "@/components/status-badge";
import { useToast } from "@/components/toast-provider";
import { patchDraftDocument } from "@/services/api.jobs";
import type { DraftDocumentResponse, TailoringRunResponse, ValidationFinding } from "@/types/api";

function groupFindings(findings: ValidationFinding[]) {
  return {
    errors: findings.filter((finding) => finding.severity === "error"),
    warnings: findings.filter((finding) => finding.severity === "warning"),
    info: findings.filter((finding) => finding.severity === "info"),
  };
}

function docLabel(draft: DraftDocumentResponse) {
  return draft.doc_type === "cover_letter" ? "Cover letter" : "Resume";
}

function validationGroups(groupedFindings: ReturnType<typeof groupFindings>) {
  return [
    { label: "Errors", findings: groupedFindings.errors },
    { label: "Warnings", findings: groupedFindings.warnings },
    { label: "Info", findings: groupedFindings.info },
  ] as const;
}

export function ReviewPanel({
  run,
  onDraftUpdated,
}: {
  run: TailoringRunResponse | null;
  onDraftUpdated: (draft: DraftDocumentResponse) => void;
}) {
  const { pushToast } = useToast();
  const [activeDraftId, setActiveDraftId] = useState<string | null>(null);
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const [draftBodies, setDraftBodies] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!run) {
      setDraftBodies({});
      return;
    }
    setDraftBodies(
      Object.fromEntries(run.draft_documents.map((draft) => [draft.id, draft.body_markdown])),
    );
  }, [run]);

  const groupedFindings = useMemo(
    () => groupFindings(run?.validation_findings ?? []),
    [run?.validation_findings],
  );

  async function handleApprove(draft: DraftDocumentResponse) {
    setActiveDraftId(draft.id);
    try {
      const updated = await patchDraftDocument(draft.id, { status: "approved" });
      onDraftUpdated(updated);
      pushToast(`${draft.title} approved.`, "success");
    } catch (error) {
      pushToast(error instanceof Error ? error.message : "Failed to approve draft.", "error");
    } finally {
      setActiveDraftId(null);
    }
  }

  async function handleBodySave(draft: DraftDocumentResponse) {
    setActiveDraftId(draft.id);
    try {
      const updated = await patchDraftDocument(draft.id, {
        body_markdown: draftBodies[draft.id] ?? draft.body_markdown,
      });
      onDraftUpdated(updated);
      setEditingDraftId(null);
      pushToast(`${draft.title} saved.`, "success");
    } catch (error) {
      pushToast(error instanceof Error ? error.message : "Failed to save draft.", "error");
    } finally {
      setActiveDraftId(null);
    }
  }

  if (!run) {
    return (
      <Panel eyebrow="Review" title="Draft review and validation">
        <p className="text-sm text-ink/70">Run tailoring to review citations and edit drafts.</p>
      </Panel>
    );
  }

  return (
    <Panel eyebrow="Review" title="Draft review and validation">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center gap-3">
          <StatusBadge label={run.status} />
          <div className="rounded-full border border-black/10 bg-paper px-4 py-2 text-sm text-ink/72">
            Coverage: {run.coverage_score ?? "—"}%
          </div>
          <div className="rounded-full border border-black/10 bg-paper px-4 py-2 text-sm text-ink/72">
            Progress: {run.progress_percentage}%
          </div>
          <div className="rounded-full border border-black/10 bg-paper px-4 py-2 text-sm text-ink/72">
            Drafts: {run.draft_documents.length}
          </div>
        </div>

        <div className="grid gap-4 xl:grid-cols-3">
          <div className="rounded-[1.5rem] border border-black/10 bg-paper/75 p-4">
            <div className="text-xs uppercase tracking-[0.16em] text-ink/52">Missing skills</div>
            <div className="mt-3 flex flex-wrap gap-2">
              {run.missing_skills.length ? (
                run.missing_skills.slice(0, 8).map((skill) => (
                  <span
                    key={skill}
                    className="rounded-full border border-black/10 bg-white/85 px-3 py-1 text-xs uppercase tracking-[0.12em] text-ink/65"
                  >
                    {skill}
                  </span>
                ))
              ) : (
                <span className="text-sm text-ink/70">No uncovered skill requirements.</span>
              )}
            </div>
            {run.missing_skills.length > 8 ? (
              <details className="mt-4 rounded-2xl border border-black/10 bg-white/70 p-3">
                <summary className="cursor-pointer text-sm font-medium text-ink">
                  Show all missing skills
                </summary>
                <div className="mt-3 flex flex-wrap gap-2">
                  {run.missing_skills.slice(8).map((skill) => (
                    <span
                      key={skill}
                      className="rounded-full border border-black/10 bg-paper px-3 py-1 text-xs uppercase tracking-[0.12em] text-ink/60"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              </details>
            ) : null}
          </div>

          <div className="rounded-[1.5rem] border border-black/10 bg-paper/75 p-4">
            <div className="text-xs uppercase tracking-[0.16em] text-ink/52">Validation summary</div>
            <div className="mt-3 grid grid-cols-3 gap-3">
              {[
                ["Errors", groupedFindings.errors.length, "text-red-700"],
                ["Warnings", groupedFindings.warnings.length, "text-amber-700"],
                ["Info", groupedFindings.info.length, "text-sky-700"],
              ].map(([label, count, accent]) => (
                <div key={label} className="rounded-2xl border border-black/10 bg-white/80 p-3">
                  <div className={`text-xl font-semibold ${accent}`}>{count}</div>
                  <div className="text-xs uppercase tracking-[0.12em] text-ink/55">{label}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-[1.5rem] border border-black/10 bg-paper/75 p-4">
            <div className="text-xs uppercase tracking-[0.16em] text-ink/52">Validation findings</div>
            <div className="mt-3 space-y-3">
              {validationGroups(groupedFindings).map(({ label, findings }) => (
                <details
                  key={label}
                  className="rounded-2xl border border-black/10 bg-white/80 p-3"
                  open={label === "Errors" && findings.length > 0}
                >
                  <summary className="cursor-pointer text-sm font-medium text-ink">
                    {label} ({findings.length})
                  </summary>
                  {findings.length ? (
                    <ul className="mt-3 space-y-3 text-sm leading-6 text-ink/75">
                      {findings.map((finding, index) => (
                        <li key={`${finding.message}-${index}`} className="rounded-xl bg-paper/85 p-3">
                          <div className="font-medium text-ink">{finding.message}</div>
                          {finding.fragment_ids.length ? (
                            <div className="mt-2 flex flex-wrap gap-2">
                              {finding.fragment_ids.map((fragmentId) => (
                                <span
                                  key={fragmentId}
                                  className="rounded-full border border-black/10 bg-white/80 px-3 py-1 text-[11px] uppercase tracking-[0.12em] text-ink/55"
                                >
                                  {fragmentId.slice(0, 8)}
                                </span>
                              ))}
                            </div>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-3 text-sm text-ink/65">No {label.toLowerCase()} to review.</p>
                  )}
                </details>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-5">
          {run.draft_documents.map((draft) => {
            const isEditing = editingDraftId === draft.id;
            const currentBody = draftBodies[draft.id] ?? draft.body_markdown;
            return (
              <div
                key={draft.id}
                className="rounded-[1.75rem] border border-black/10 bg-[linear-gradient(180deg,_rgba(252,250,244,0.92),_rgba(255,255,255,0.88))] p-5"
              >
                <div className="mb-4 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="space-y-2">
                    <div className="text-xs uppercase tracking-[0.16em] text-ink/52">
                      {docLabel(draft)}
                    </div>
                    <h3 className="font-display text-2xl text-ink">{draft.title}</h3>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <StatusBadge label={draft.status} />
                    <button
                      type="button"
                      onClick={() => {
                        setEditingDraftId(isEditing ? null : draft.id);
                        setDraftBodies((current) => ({
                          ...current,
                          [draft.id]: current[draft.id] ?? draft.body_markdown,
                        }));
                      }}
                      className="rounded-full border border-black/10 bg-white/80 px-4 py-2 text-sm font-medium text-ink"
                    >
                      {isEditing ? "Close editor" : "Edit draft"}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleApprove(draft)}
                      disabled={activeDraftId === draft.id}
                      className="inline-flex items-center justify-center gap-2 rounded-full bg-moss px-5 py-2.5 text-sm font-medium text-white disabled:opacity-50"
                    >
                      {activeDraftId === draft.id ? <Spinner /> : null}
                      Approve
                    </button>
                  </div>
                </div>

                <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
                  <div className="rounded-[1.5rem] border border-black/10 bg-white/78 p-5">
                    {isEditing ? (
                      <div className="space-y-3">
                        <textarea
                          className="min-h-72 w-full rounded-2xl border border-black/10 bg-paper/70 px-4 py-3 font-mono text-sm leading-7 text-ink/85"
                          value={currentBody}
                          onChange={(event) =>
                            setDraftBodies((current) => ({
                              ...current,
                              [draft.id]: event.target.value,
                            }))
                          }
                        />
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={() => void handleBodySave(draft)}
                            disabled={activeDraftId === draft.id}
                            className="inline-flex items-center justify-center gap-2 rounded-full border border-black/10 bg-ink px-5 py-2.5 text-sm font-medium text-white disabled:opacity-50"
                          >
                            {activeDraftId === draft.id ? <Spinner /> : null}
                            Save draft
                          </button>
                        </div>
                      </div>
                    ) : (
                      <MarkdownPreview content={draft.body_markdown} />
                    )}
                  </div>

                  <div className="space-y-4">
                    <details className="rounded-[1.5rem] border border-black/10 bg-white/78 p-4" open>
                      <summary className="cursor-pointer text-sm font-medium text-ink">
                        Citations ({draft.citations.length})
                      </summary>
                      {draft.citations.length ? (
                        <div className="mt-3 space-y-3">
                          {draft.citations.map((citation) => (
                            <div key={citation.fragment_id} className="rounded-xl bg-paper/80 p-3">
                              <div className="text-[11px] uppercase tracking-[0.14em] text-ink/50">
                                Fragment {citation.fragment_id.slice(0, 8)}
                              </div>
                              <div className="mt-1 text-sm leading-6 text-ink/75">
                                {citation.rationale}
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="mt-3 text-sm text-ink/65">No citations attached to this draft.</p>
                      )}
                    </details>

                    <details className="rounded-[1.5rem] border border-black/10 bg-white/78 p-4">
                      <summary className="cursor-pointer text-sm font-medium text-ink">
                        Raw markdown
                      </summary>
                      <pre className="mt-3 overflow-x-auto whitespace-pre-wrap rounded-xl bg-paper/85 p-3 font-mono text-xs leading-6 text-ink/72">
                        {draft.body_markdown}
                      </pre>
                    </details>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </Panel>
  );
}
