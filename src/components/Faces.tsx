import { useMemo, useRef, useState } from "react";
import type { ModeId } from "../engine/types";
import { isLand } from "../lib/land";
import { compact } from "./ui";

/** Small interactive previews of each game's instrument. They respond to the pointer, never play on their own. */

const LAT_TOP = 78, LAT_BOT = -56;
let worldCache: string | null = null;
/** Land as horizontal scan runs, 4 degree rows, in a 360 x 134 box (x = lng + 180, y = 78 - lat). */
function worldRuns(): string {
  if (worldCache) return worldCache;
  let d = "";
  for (let lat = LAT_TOP; lat >= LAT_BOT; lat -= 4) {
    let start: number | null = null;
    for (let lng = -180; lng <= 180; lng += 2) {
      const land = lng < 180 && isLand(lat, lng + 1);
      if (land && start === null) start = lng;
      if (!land && start !== null) { d += `M${start + 180} ${LAT_TOP - lat}H${lng + 180}`; start = null; }
    }
  }
  return (worldCache = d);
}

function WorldLines({ opacity = 0.55 }: { opacity?: number }) {
  const d = useMemo(worldRuns, []);
  return (
    <g>
      {Array.from({ length: 34 }, (_, k) => <line key={k} x1={0} x2={360} y1={k * 4} y2={k * 4} stroke="var(--ink)" strokeWidth={1.1} opacity={0.07} />)}
      <path d={d} stroke="var(--ink)" strokeWidth={2} strokeLinecap="round" opacity={opacity} />
    </g>
  );
}

function usePointer(w: number, h: number, rest: [number, number]) {
  const ref = useRef<SVGSVGElement>(null);
  const [p, setP] = useState<[number, number] | null>(null);
  const on = (e: React.PointerEvent) => {
    const r = ref.current?.getBoundingClientRect(); if (!r) return;
    setP([((e.clientX - r.left) / r.width) * w, ((e.clientY - r.top) / r.height) * h]);
  };
  return { ref, at: p ?? rest, active: p !== null, bind: { onPointerMove: on, onPointerDown: on, onPointerLeave: () => setP(null) } };
}

function OrbitFace() {
  const { ref, at, active, bind } = usePointer(360, 134, [196, 34]);
  const lat = LAT_TOP - at[1], lng = at[0] - 180;
  return (
    <svg ref={ref} viewBox="0 0 360 134" className="h-full w-full touch-none" {...bind} aria-hidden>
      <WorldLines />
      <g style={{ transform: `translate(${at[0]}px, ${at[1]}px)`, transition: active ? "transform 90ms linear" : "transform 600ms cubic-bezier(.2,.8,.2,1)" }}>
        <circle r={15} fill="none" stroke="var(--mode)" strokeWidth={1.6} />
        <circle r={2.4} fill="var(--mode)" />
        <path d="M0 -24v6M0 18v6M-24 0h6M18 0h6" stroke="var(--mode)" strokeWidth={1.6} />
      </g>
      <text x={8} y={128} fontSize={11} fill="var(--muted)" style={{ fontVariantNumeric: "tabular-nums" }}>
        {`${Math.abs(lat).toFixed(1)}°${lat >= 0 ? "N" : "S"}  ${Math.abs(lng).toFixed(1)}°${lng >= 0 ? "E" : "W"}`}
      </text>
    </svg>
  );
}

const ORIGIN_AT: [number, number] = [44 + 180, LAT_TOP - 33]; // Fertile Crescent
const SOURCES: [number, number][] = [[-100 + 180, LAT_TOP - 40], [-60 + 180, LAT_TOP + 15], [105 + 180, LAT_TOP - 35], [135 + 180, LAT_TOP + 25], [10 + 180, LAT_TOP - 52], [25 + 180, LAT_TOP + 28]];
function OriginFace() {
  const [hot, setHot] = useState(false);
  return (
    <svg viewBox="0 0 360 134" className="h-full w-full" onPointerEnter={() => setHot(true)} onPointerLeave={() => setHot(false)} onPointerDown={() => setHot((h) => !h)} aria-hidden>
      <WorldLines opacity={0.4} />
      {SOURCES.map(([x, y], k) => {
        const mx = (x + ORIGIN_AT[0]) / 2, my = Math.min(y, ORIGIN_AT[1]) - 26;
        return (
          <g key={k}>
            <circle cx={x} cy={y} r={2.6} fill="var(--ink)" opacity={0.6} />
            <path d={`M${x} ${y}Q${mx} ${my} ${ORIGIN_AT[0]} ${ORIGIN_AT[1]}`} fill="none" stroke="var(--mode)" strokeWidth={1.5} strokeLinecap="round"
              pathLength={1} strokeDasharray="1 1" style={{ strokeDashoffset: hot ? 0 : 1, transition: `stroke-dashoffset 900ms cubic-bezier(.2,.8,.2,1) ${k * 70}ms` }} />
          </g>
        );
      })}
      <circle cx={ORIGIN_AT[0]} cy={ORIGIN_AT[1]} r={hot ? 7 : 4.5} fill="var(--mode)" style={{ transition: "r 400ms" }} />
      <text x={8} y={128} fontSize={11} fill="var(--muted)">{hot ? "Wheat: first domesticated in the Fertile Crescent" : "Every trail leads somewhere"}</text>
    </svg>
  );
}

function ScaleFace() {
  const { ref, at, active, bind } = usePointer(360, 134, [205, 0]);
  const decades = 9, x0 = 18, x1 = 342, px = (x1 - x0) / decades;
  const v = 10 ** ((at[0] - x0) / px);
  return (
    <svg ref={ref} viewBox="0 0 360 134" className="h-full w-full touch-none" {...bind} aria-hidden>
      {Array.from({ length: decades }, (_, e) => Array.from({ length: 9 }, (_, m) => {
        const x = x0 + (e + Math.log10(m + 1)) * px;
        return <line key={`${e}-${m}`} x1={x} x2={x} y1={m === 0 ? 34 : m === 4 ? 46 : 54} y2={92} stroke={m === 0 ? "var(--ink)" : "var(--muted)"} strokeWidth={m === 0 ? 1.6 : 1} opacity={m === 0 ? 0.85 : 0.5} />;
      }))}
      <line x1={x1} x2={x1} y1={34} y2={92} stroke="var(--ink)" strokeWidth={1.6} opacity={0.85} />
      {Array.from({ length: decades + 1 }, (_, e) => e % 3 === 0 && <text key={e} x={x0 + e * px} y={110} textAnchor="middle" fontSize={11} fill="var(--muted)">{compact(10 ** e)}</text>)}
      <g style={{ transform: `translateX(${Math.min(x1, Math.max(x0, at[0]))}px)`, transition: active ? "transform 60ms linear" : "transform 600ms cubic-bezier(.2,.8,.2,1)" }}>
        <line y1={20} y2={98} stroke="var(--mode)" strokeWidth={2.2} />
        <path d="M-6 16h12l-6 8z" fill="var(--mode)" />
        <text y={12} textAnchor="middle" fontSize={12} fontWeight={600} fill="var(--mode)" style={{ fontVariantNumeric: "tabular-nums" }}>{compact(Math.min(1e9, Math.max(1, v)))}</text>
      </g>
    </svg>
  );
}

const GROUPS = [46, 22, 12, 8, 12];
function MajorityFace() {
  const [hot, setHot] = useState<number | null>(null);
  const owner: number[] = []; GROUPS.forEach((n, g) => { for (let i = 0; i < n; i++) owner.push(g); });
  return (
    <svg viewBox="0 0 360 134" className="h-full w-full" onPointerLeave={() => setHot(null)} aria-hidden>
      {owner.map((g, i) => {
        const col = i % 20, row = Math.floor(i / 20);
        const on = hot === null ? g === 0 : hot === g;
        return (
          <circle key={i} cx={30 + col * 15.7} cy={22 + row * 20} r={hot !== null && !on ? 3 : 5.6}
            fill={on ? "var(--mode)" : g === 4 ? "var(--line-strong)" : "var(--ink-2)"} opacity={on ? 1 : g === 4 ? 0.8 : 0.55 - g * 0.1}
            style={{ transition: "r 200ms, fill 200ms" }} onPointerEnter={() => setHot(g)} onPointerDown={() => setHot(g)} />
        );
      })}
      <text x={8} y={128} fontSize={11} fill="var(--muted)">{hot === null ? "One dot, one answer" : hot === 4 ? "Everyone else" : `${GROUPS[hot]} people said the same thing`}</text>
    </svg>
  );
}

export function Face({ mode }: { mode: ModeId }) {
  if (mode === "orbit") return <OrbitFace />;
  if (mode === "origin") return <OriginFace />;
  if (mode === "scale") return <ScaleFace />;
  return <MajorityFace />;
}
