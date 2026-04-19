export function StatusBadge({ label }: { label: string }) {
  const normalized = label.replaceAll("_", " ");
  return (
    <span className="inline-flex rounded-full border border-black/10 bg-paper px-3 py-1 text-xs font-medium uppercase tracking-[0.18em] text-ink/70">
      {normalized}
    </span>
  );
}

