import { useEffect, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import type { ModeId } from "../engine/types";

export const MODE_NAME: Record<ModeId, string> = { orbit: "Orbit", origin: "Origin", scale: "Scale", majority: "Majority" };
export const MODES: ModeId[] = ["orbit", "origin", "scale", "majority"];

const reduced = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Eases a number toward target. Reduced motion: jumps straight there. */
export function useCountUp(target: number, ms = 900, from = 0): number {
  const [v, setV] = useState(reduced() ? target : from);
  const fromRef = useRef(from);
  useEffect(() => {
    if (reduced()) { setV(target); return; }
    const start = performance.now(), a = fromRef.current;
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      const e = 1 - Math.pow(1 - t, 3);
      const x = a + (target - a) * e;
      setV(x); fromRef.current = x;
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}

/** A score set in Anybody whose width and weight grow with the score itself: 0 is narrow and light, max is wide and heavy. */
export function Reading({ value, max, className = "", animate = true, style }: { value: number; max: number; className?: string; animate?: boolean; style?: CSSProperties }) {
  const counted = useCountUp(value, 1100);
  const v = animate ? counted : value;
  const f = Math.max(0, Math.min(1, v / max));
  return (
    <span className={`tnum ${className}`} style={{ fontFamily: "var(--font-display)", fontStretch: `${78 + f * 72}%`, fontWeight: Math.round(300 + f * 520), lineHeight: 0.9, ...style }}>
      {Math.round(v).toLocaleString("en-US")}
    </span>
  );
}

export function useDark(): boolean {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"));
  useEffect(() => {
    const mo = new MutationObserver(() => setDark(document.documentElement.classList.contains("dark")));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => mo.disconnect();
  }, []);
  return dark;
}

/** The brand mark: a globe outline cut by one meridian. */
export function Mark({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden>
      <circle cx="16" cy="16" r="13" stroke="currentColor" strokeWidth="2" />
      <ellipse cx="16" cy="16" rx="5.5" ry="13" stroke="currentColor" strokeWidth="1.4" opacity=".45" />
      <path d="M16 3v26" stroke="var(--signal)" strokeWidth="2.2" />
    </svg>
  );
}

/** Round track: one segment per round, each filled to that round's score. */
export function Track({ scores, total, current }: { scores: (number | null)[]; total: number; current: number }) {
  return (
    <div className="track" role="img" aria-label={`Round ${Math.min(current + 1, total)} of ${total}`}>
      {Array.from({ length: total }, (_, k) => (
        <span key={k} data-current={k === current && scores[k] == null}>
          <i style={{ transform: `scaleX(${scores[k] != null ? Math.max(0.04, (scores[k] as number) / 1000) : 0})` }} />
        </span>
      ))}
    </div>
  );
}

/** Top rail for every game screen. Replaces the site header while playing. */
export function GameRail({ mode, label, scores, total, current, onExit, children }: { mode: ModeId; label: string; scores: (number | null)[]; total: number; current: number; onExit: () => void; children?: ReactNode }) {
  const sum = scores.reduce<number>((s, x) => s + (x ?? 0), 0);
  return (
    <div className="sticky top-0 z-40 border-b border-[var(--line)] bg-[color-mix(in_srgb,var(--bg)_90%,transparent)] backdrop-blur-md" data-mode={mode}>
      <div className="wrap flex h-14 items-center gap-3 sm:gap-5">
        <button className="flex items-center gap-2 rounded-full pr-2 text-[var(--ink)]" onClick={onExit} aria-label="Leave game and go home" data-testid="rail-exit">
          <Mark size={24} />
          <span className="hidden text-sm font-medium sm:inline">Leave</span>
        </button>
        <div className="min-w-0">
          <p className="headline truncate text-[17px] leading-none">{MODE_NAME[mode]}</p>
          <p className="truncate text-xs text-[var(--muted)]">{label}</p>
        </div>
        <div className="ml-auto flex min-w-0 flex-1 items-center gap-3 sm:max-w-md">
          <div className="min-w-0 flex-1"><Track scores={scores} total={total} current={current} /></div>
          <p className="tnum shrink-0 text-sm"><Reading value={sum} max={total * 1000} className="text-[22px]" /><span className="text-[var(--muted)]"> / {(total * 1000).toLocaleString("en-US")}</span></p>
        </div>
        {children}
      </div>
    </div>
  );
}

const AV = ["var(--c-orbit)", "var(--c-origin)", "var(--c-scale)", "var(--c-majority)"];
export function Avatar({ name, size = 36 }: { name: string; size?: number }) {
  let h = 0; for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return (
    <span className="inline-grid shrink-0 place-items-center rounded-full font-semibold" style={{ width: size, height: size, background: AV[h % 4], color: "var(--on-mode)", fontSize: size * 0.42 }} aria-hidden>
      {(name.trim()[0] ?? "?").toUpperCase()}
    </span>
  );
}

/** Six-character room code entry: one real input under six visual cells. */
export function CodeInput({ value, onChange, length = 6 }: { value: string; onChange: (v: string) => void; length?: number }) {
  const [focus, setFocus] = useState(false);
  return (
    <label className="relative block cursor-text">
      <span className="sr-only">Room code</span>
      <span className="flex gap-1.5 sm:gap-2" aria-hidden>
        {Array.from({ length }, (_, k) => {
          const active = focus && (k === value.length || (k === length - 1 && value.length === length));
          return (
            <span key={k} className="grid h-14 flex-1 place-items-center rounded-xl border bg-[var(--surface)] text-2xl font-semibold transition-colors"
              style={{ fontFamily: "var(--font-display)", fontStretch: "110%", borderColor: active ? "var(--signal)" : "var(--line-strong)", boxShadow: active ? "0 0 0 3px color-mix(in srgb, var(--signal) 22%, transparent)" : undefined }}>
              {value[k] ?? ""}
            </span>
          );
        })}
      </span>
      <input className="absolute inset-0 h-full w-full cursor-text opacity-0" value={value} maxLength={length} autoComplete="off" autoCapitalize="characters" spellCheck={false}
        onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
        onChange={(e) => onChange(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, length))} data-testid="room-join-code" aria-label="Room code" />
    </label>
  );
}

export const fmtKm = (km: number) => km < 1 ? `${Math.round(km * 1000)} m` : km < 100 ? `${km.toFixed(1)} km` : `${Math.round(km).toLocaleString("en-US")} km`;

const SUFFIX: [number, string][] = [[1e12, "T"], [1e9, "B"], [1e6, "M"], [1e3, "K"]];
export function compact(v: number): string {
  for (const [n, s] of SUFFIX) if (Math.abs(v) >= n) return `${+(v / n).toPrecision(3)}${s}`;
  return `${+v.toPrecision(3)}`;
}
