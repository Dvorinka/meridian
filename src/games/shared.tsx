import type { ReactNode } from "react";

export const fmtKm = (km: number) => km < 1 ? `${Math.round(km * 1000)} m` : km < 100 ? `${km.toFixed(1)} km` : `${Math.round(km).toLocaleString()} km`;

export function Shell({ kicker, title, accent, children }: { kicker: string; title: ReactNode; accent: string; children: ReactNode }) {
  return (
    <section className="mx-auto w-full max-w-3xl px-4 pb-16 pt-8 sm:px-6">
      <span className={`chip ${accent}`}>{kicker}</span>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
      {children}
    </section>
  );
}

export function Progress({ done, total }: { done: number; total: number }) {
  return <div className="mt-6 flex gap-1.5" aria-hidden>{Array.from({ length: total }, (_, k) => <span key={k} className={`h-1.5 flex-1 rounded ${k < done - 0.5 ? "bg-emerald-500" : k === done - 1 || k === done ? "bg-[var(--accent)]" : "bg-black/25 dark:bg-white/25"}`} />)}</div>;
}
