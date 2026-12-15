import { useState } from "react";
import { MODES, MODE_NAME, Reading } from "./components/ui";
import { DAILY_ROUNDS } from "./engine/types";
import type { ModeId } from "./engine/types";

interface Props {
  mode: ModeId; daily: boolean; total: number; rounds: { label: string; score: number }[]; date: string;
  doneToday: Partial<Record<ModeId, number>>; starting: string | null;
  onPlay: (mode: ModeId, daily: boolean) => void; onHome: () => void;
}

/** Share text without emoji: one five-step bar per round. */
export function shareText(mode: ModeId, date: string, total: number, rounds: { score: number }[], daily: boolean): string {
  const max = rounds.length * 1000;
  const bars = rounds.map((r) => { const n = Math.round((r.score / 1000) * 5); return "■".repeat(n) + "□".repeat(5 - n); }).join(" ");
  return `Meridian ${MODE_NAME[mode]}${daily ? `, ${date}` : " practice"}\n${total.toLocaleString("en-US")} / ${max.toLocaleString("en-US")}\n${bars}`;
}

export default function Results({ mode, daily, total, rounds, date, doneToday, starting, onPlay, onHome }: Props) {
  const [copied, setCopied] = useState(false);
  const max = DAILY_ROUNDS[mode] * 1000;
  const text = shareText(mode, date, total, rounds, daily);
  const next = MODES.find((m) => m !== mode && doneToday[m] === undefined);
  const copy = () => navigator.clipboard?.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800); }).catch(() => undefined);

  return (
    <main className="wrap pb-24 pt-10 sm:pt-16" data-mode={mode} data-testid="result-screen">
      <p className="tag">{MODE_NAME[mode]}, {daily ? "daily set complete" : "practice complete"}</p>
      <div className="mt-6 flex flex-wrap items-end gap-x-6 gap-y-2">
        <Reading value={total} max={max} className="text-[clamp(96px,20vw,232px)]" />
        <p className="pb-3 text-xl text-[var(--muted)] sm:pb-6">of {max.toLocaleString("en-US")}</p>
      </div>
      <div className="mt-12 grid gap-12 lg:grid-cols-[1.3fr_1fr]">
        <ol className="space-y-4">
          {rounds.map((r, i) => (
            <li key={i} className="reveal-in grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 sm:grid-cols-[minmax(0,240px)_1fr_auto]" style={{ animationDelay: `${120 + i * 70}ms` }}>
              <span className="truncate text-[var(--ink-2)]">{r.label}</span>
              <span className="col-span-2 row-start-2 h-2.5 overflow-hidden rounded-full bg-[var(--line)] sm:col-span-1 sm:row-start-auto">
                <span className="block h-full rounded-full bg-[var(--mode)]" style={{ width: `${Math.max(1, r.score / 10)}%` }} />
              </span>
              <strong className="tnum w-14 text-right">{r.score.toLocaleString("en-US")}</strong>
            </li>
          ))}
        </ol>
        <div>
          <p className="headline text-xl">Share it</p>
          <pre className="panel mt-4 whitespace-pre-wrap p-5 font-sans text-[15px] leading-relaxed" data-testid="share-text">{text}</pre>
          <button className="btn btn-quiet mt-3" onClick={() => void copy()}>{copied ? "Copied" : "Copy result"}</button>
        </div>
      </div>
      <div className="mt-14 flex flex-wrap gap-3 border-t border-[var(--line)] pt-8">
        {daily && next && <button className="btn btn-cta btn-lg" disabled={starting !== null} onClick={() => onPlay(next, true)} data-testid="result-next">Next: today's {MODE_NAME[next]}</button>}
        <button className={`btn btn-lg ${daily && next ? "btn-quiet" : "btn-cta"}`} disabled={starting !== null} onClick={() => onPlay(mode, false)}>Practice {MODE_NAME[mode]}</button>
        <button className="btn btn-quiet btn-lg" onClick={onHome}>Home</button>
      </div>
    </main>
  );
}
