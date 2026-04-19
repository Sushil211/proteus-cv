"use client";

import { MetricCard } from "@/components/metric-card";
import type { UsageResponse } from "@/types/api";

export function UsageCard({ usage }: { usage: UsageResponse | null }) {
  return (
    <div className="grid gap-4 md:grid-cols-3">
      <MetricCard
        label="Credits"
        value={usage?.remaining_credits ?? "—"}
        hint="Calculated from the local usage ledger: free credits minus tailoring runs and exports."
      />
      <MetricCard
        label="Today"
        value={usage?.consumed_today ?? "—"}
        hint="Tailoring runs and exports count toward daily usage."
      />
      <MetricCard
        label="State"
        value={usage?.billing_state ?? "—"}
        hint="Billing stays decoupled from generation logic."
      />
    </div>
  );
}
