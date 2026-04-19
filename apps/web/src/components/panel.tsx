import type { ReactNode } from "react";

export function Panel({
  title,
  eyebrow,
  children,
}: {
  title: string;
  eyebrow: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-[1.75rem] border border-black/10 bg-white/70 p-6 shadow-card backdrop-blur">
      <div className="mb-5">
        <div className="text-xs uppercase tracking-[0.22em] text-ink/55">{eyebrow}</div>
        <h2 className="mt-2 font-display text-3xl text-ink">{title}</h2>
      </div>
      {children}
    </section>
  );
}

