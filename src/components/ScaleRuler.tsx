import { useEffect, useRef, useState } from "react";
import { compact } from "./ui";

const MIN_E = -1, MAX_E = 10;
const clampE = (e: number) => Math.min(MAX_E, Math.max(MIN_E, e));
const round2 = (v: number) => +v.toPrecision(2);

/** Parses what people actually type: "1,200,000", "1 200 000", "1.2m", "4.3 billion", "82,7". Null if not a number. */
export function parseEstimate(raw: string): number | null {
  let s = raw.trim().toLowerCase().replace(/[\s_']/g, "");
  if (!s) return null;
  const mult: [RegExp, number][] = [[/(trillion|tn|t)$/, 1e12], [/(billion|bn|b)$/, 1e9], [/(million|mn|m)$/, 1e6], [/(thousand|k)$/, 1e3]];
  let m = 1;
  for (const [re, f] of mult) if (re.test(s)) { s = s.replace(re, ""); m = f; break; }
  if (s.includes(",") && s.includes(".")) s = s.replace(/,/g, "");
  else if (s.includes(",")) s = /^-?\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, "") : s.replace(",", ".");
  if (!/^-?\d*\.?\d+$/.test(s)) return null;
  const v = Number(s) * m;
  return Number.isFinite(v) ? v : null;
}

/** "124.5 million" style reading for large values, plain digits below a million. */
export function inWords(v: number): string {
  const a = Math.abs(v);
  const f = (n: number, w: string) => `${(+(v / n).toPrecision(4)).toLocaleString("en-US")} ${w}`;
  if (a >= 1e12) return f(1e12, "trillion");
  if (a >= 1e9) return f(1e9, "billion");
  if (a >= 1e6) return f(1e6, "million");
  return (+v.toPrecision(6)).toLocaleString("en-US");
}

interface Props {
  value: number | null;
  onChange?: (v: number) => void;
  disabled?: boolean;
  /** After scoring: the correct value, shown against the estimate. */
  answer?: number | null;
  unit: string;
}

/** Logarithmic tape. Drag it, flick it, or use arrow keys; each decade is the same width so 80 and 80 million are equally easy to set.
 *  The range never depends on the question, so the tape cannot hint at the answer. */
export default function ScaleRuler({ value, onChange, disabled, answer, unit }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(600);
  const [pos, setPos] = useState(() => (value && value > 0 ? clampE(Math.log10(value)) : 3));
  const posRef = useRef(pos); posRef.current = pos;
  const drag = useRef<{ x: number; vel: number; t: number } | null>(null);
  const px = Math.max(110, Math.min(190, w / 4.2));

  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    if (box.current) ro.observe(box.current);
    return () => ro.disconnect();
  }, []);

  // Typed values move the tape (but don't fight an active drag).
  useEffect(() => {
    if (drag.current || value == null || value <= 0) return;
    const e = clampE(Math.log10(value));
    if (Math.abs(e - posRef.current) > 0.004) setPos(e);
  }, [value]);

  const revealing = answer != null && value != null;
  const ge = value && value > 0 ? clampE(Math.log10(value)) : MIN_E;
  const ae = answer && answer > 0 ? clampE(Math.log10(answer)) : MIN_E;
  // On reveal, centre between the estimate and the truth.
  const viewE = revealing ? (ge + ae) / 2 : pos;
  // On reveal, also zoom out until both marks fit.
  const pxv = revealing ? Math.min(px, (w - 110) / Math.max(0.3, Math.abs(ge - ae))) : px;
  const shift = w / 2 - (viewE - MIN_E) * pxv;
  const xOf = (e: number) => shift + (e - MIN_E) * pxv;

  const set = (e: number) => { const c = clampE(e); setPos(c); onChange?.(round2(10 ** c)); };

  const onDown = (ev: React.PointerEvent) => {
    if (disabled || revealing) return;
    (ev.target as Element).setPointerCapture(ev.pointerId);
    drag.current = { x: ev.clientX, vel: 0, t: performance.now() };
  };
  const onMove = (ev: React.PointerEvent) => {
    const d = drag.current; if (!d) return;
    const now = performance.now();
    const dx = ev.clientX - d.x;
    d.vel = (dx / Math.max(8, now - d.t)) * 16; d.x = ev.clientX; d.t = now;
    set(posRef.current - dx / px);
  };
  const onUp = () => {
    const d = drag.current; drag.current = null; if (!d) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let v = d.vel;
    const glide = () => { if (Math.abs(v) < 0.3 || drag.current) return; set(posRef.current - v / px); v *= 0.88; requestAnimationFrame(glide); };
    requestAnimationFrame(glide);
  };
  const onKey = (ev: React.KeyboardEvent) => {
    if (disabled || revealing) return;
    const step = { ArrowRight: 0.02, ArrowUp: 0.02, ArrowLeft: -0.02, ArrowDown: -0.02, PageUp: 1, PageDown: -1 }[ev.key];
    if (step === undefined) return;
    ev.preventDefault();
    set(posRef.current + step * (ev.shiftKey && Math.abs(step) < 1 ? 10 : 1));
  };

  const ticks: { x: number; major: boolean; mid: boolean; label?: string }[] = [];
  for (let e = MIN_E; e <= MAX_E; e++) for (let m = 1; m <= (e === MAX_E || pxv < 55 ? 1 : 9); m++) {
    const x = xOf(e + Math.log10(m));
    if (x < -40 || x > w + 40) continue;
    ticks.push({ x, major: m === 1, mid: m === 5, label: m === 1 ? compact(10 ** e) : undefined });
  }
  const clampX = (x: number) => Math.min(w - 14, Math.max(14, x));
  const gx = clampX(xOf(ge)), ax = clampX(xOf(ae));
  // Keep the two labels apart when the marks nearly coincide.
  const near = Math.abs(gx - ax) < 60;
  const youAnchor = near ? (gx <= ax ? "end" : "start") : "middle";
  const ansAnchor = near ? (gx <= ax ? "start" : "end") : "middle";

  return (
    <div ref={box} className="relative select-none" data-testid="scale-ruler">
      <div
        role="slider" tabIndex={disabled || revealing ? -1 : 0}
        aria-label={`Estimate in ${unit}`} aria-valuemin={10 ** MIN_E} aria-valuemax={10 ** MAX_E}
        aria-valuenow={value ?? undefined} aria-valuetext={value != null ? `${inWords(value)} ${unit}` : "not set"}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onKeyDown={onKey}
        className="relative h-[132px] overflow-hidden rounded-[20px] border border-[var(--line)] bg-[var(--surface)] outline-offset-4"
        style={{ cursor: disabled || revealing ? "default" : "ew-resize", touchAction: "pan-y", maskImage: "linear-gradient(90deg, transparent, #000 9%, #000 91%, transparent)" }}
      >
        <svg width={w} height={132} className="absolute inset-0" aria-hidden>
          {revealing && (
            <rect x={Math.min(xOf(ge), xOf(ae))} y={30} width={Math.abs(xOf(ae) - xOf(ge))} height={72} fill="var(--mode)" opacity={0.16} className="reveal-in" />
          )}
          {ticks.map((t, k) => (
            <g key={k}>
              <line x1={t.x} x2={t.x} y1={t.major ? 30 : t.mid ? 44 : 52} y2={102} stroke={t.major ? "var(--ink)" : "var(--muted)"} strokeWidth={t.major ? 1.6 : 1} opacity={t.major ? 0.9 : 0.55} />
              {t.label && <text x={t.x} y={122} textAnchor="middle" fontSize={13} fontWeight={520} fill="var(--muted)" style={{ fontVariantNumeric: "tabular-nums" }}>{t.label}</text>}
            </g>
          ))}
          {!revealing && (
            <g>
              <line x1={w / 2} x2={w / 2} y1={8} y2={108} stroke="var(--mode)" strokeWidth={2.5} />
              <path d={`M${w / 2 - 7} 8h14l-7 9z`} fill="var(--mode)" />
            </g>
          )}
          {revealing && (
            <g className="reveal-in">
              <line x1={gx} x2={gx} y1={20} y2={108} stroke="var(--mode)" strokeWidth={2.5} />
              <text x={gx + (youAnchor === "start" ? 4 : youAnchor === "end" ? -4 : 0)} y={14} textAnchor={youAnchor} fontSize={12} fontWeight={600} fill="var(--mode)">You</text>
              <rect x={ax - 7} y={59} width={14} height={14} transform={`rotate(45 ${ax} 66)`} fill="var(--ink)" stroke="var(--surface)" strokeWidth={2} />
              <text x={ax + (ansAnchor === "start" ? 4 : ansAnchor === "end" ? -4 : 0)} y={14} textAnchor={ansAnchor} fontSize={12} fontWeight={600} fill="var(--ink)">Answer</text>
            </g>
          )}
        </svg>
      </div>
    </div>
  );
}
