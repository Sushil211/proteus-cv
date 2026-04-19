"use client";

import { useState } from "react";

import { Panel } from "@/components/panel";
import { Spinner } from "@/components/spinner";
import { useToast } from "@/components/toast-provider";
import { getRuntimeStatus, verifyProvider } from "@/services/api.jobs";
import type { RuntimeStatusResponse } from "@/types/api";

export function SettingsPanel({
  runtimeStatus,
  onProviderVerified,
}: {
  runtimeStatus: RuntimeStatusResponse | null;
  onProviderVerified: (runtimeStatus: RuntimeStatusResponse) => void;
}) {
  const { pushToast } = useToast();
  const [verifying, setVerifying] = useState(false);

  async function handleVerifyProvider() {
    setVerifying(true);
    try {
      const [providerStatus, nextRuntimeStatus] = await Promise.all([
        verifyProvider(),
        getRuntimeStatus(),
      ]);
      onProviderVerified(nextRuntimeStatus);
      pushToast(providerStatus.message, providerStatus.reachable ? "success" : "error");
    } catch (error) {
      pushToast(error instanceof Error ? error.message : "Provider verification failed.", "error");
    } finally {
      setVerifying(false);
    }
  }

  return (
    <Panel eyebrow="Settings" title="Runtime status">
      <div className="space-y-4 text-sm leading-7 text-ink/75">
        <div className="rounded-3xl border border-black/10 bg-paper/75 p-4">
          <div>Auth mode: {runtimeStatus?.auth_mode ?? "—"}</div>
          <div>LLM provider: {runtimeStatus?.provider ?? "—"}</div>
          <div>Fallback provider: {runtimeStatus?.fallback_provider ?? "—"}</div>
          <div>Storage mode: {runtimeStatus?.storage_mode ?? "—"}</div>
          <div>Supabase configured: {runtimeStatus?.supabase_configured ? "yes" : "no"}</div>
          <div>Upload limit: {runtimeStatus?.upload_limit_mb ?? "—"} MB</div>
        </div>

        <button
          type="button"
          onClick={() => void handleVerifyProvider()}
          disabled={verifying}
          className="inline-flex items-center justify-center gap-2 rounded-full bg-ink px-5 py-3 font-medium text-white disabled:opacity-50"
        >
          {verifying ? <Spinner /> : null}
          {verifying ? "Verifying..." : "Verify active provider"}
        </button>

        <div className="rounded-3xl border border-black/10 bg-white/75 p-4">
          <div className="font-medium text-ink">What is now real</div>
          <ul className="mt-2 space-y-2">
            <li>Resume uploads now persist to local storage or Supabase Storage and extract text server-side.</li>
            <li>Tailoring uses the selected live provider when configured, with retries and fallback.</li>
            <li>JD URLs attempt import first, then clearly fall back to manual text if scraping fails.</li>
            <li>Exports surface rendering failures clearly while preserving the HTML preview.</li>
          </ul>
        </div>
      </div>
    </Panel>
  );
}
