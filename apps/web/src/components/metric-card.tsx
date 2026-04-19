export function MetricCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: string | number;
  hint: string;
}) {
  return (
    <div className="rounded-3xl border border-black/10 bg-paper/80 p-4">
      <div className="text-xs uppercase tracking-[0.18em] text-ink/55">{label}</div>
      <div className="mt-3 text-3xl font-display text-ink">{value}</div>
      <div className="mt-2 text-sm text-ink/65">{hint}</div>
    </div>
  );
}

