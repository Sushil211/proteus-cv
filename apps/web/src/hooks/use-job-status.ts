"use client";

import { useEffect, useState } from "react";

import { getTailoringRun } from "@/services/api.jobs";
import type { TailoringRunResponse } from "@/types/api";

const TERMINAL_STATUSES = new Set(["review_ready", "failed"]);

export function useJobStatus(tailoringRunId: string | null) {
  const [run, setRun] = useState<TailoringRunResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!tailoringRunId) {
      return;
    }

    const activeRunId = tailoringRunId;
    let active = true;

    async function poll() {
      try {
        const nextRun = await getTailoringRun(activeRunId);
        if (!active) {
          return;
        }
        setRun(nextRun);
        setError(null);
        if (!TERMINAL_STATUSES.has(nextRun.status)) {
          window.setTimeout(poll, 2000);
        }
      } catch (nextError) {
        if (!active) {
          return;
        }
        setError(nextError instanceof Error ? nextError.message : "Failed to load run status");
      }
    }

    void poll();
    return () => {
      active = false;
    };
  }, [tailoringRunId]);

  return { run, error, setRun };
}
