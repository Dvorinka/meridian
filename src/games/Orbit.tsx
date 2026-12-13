import { useMemo, useState } from "react";
import MapView, { VIEW_LABEL, VIEW_ZOOM } from "../components/MapView";
import { haversineKm, scoreOrbit } from "../engine/scoring";
import type { OrbitChallenge, ViewKind } from "../engine/types";
import { fmtKm } from "./shared";

interface Props { challenges: OrbitChallenge[]; daily: boolean; onFinish: (total: number, rounds: { label: string; score: number }[]) => void }

export default function Orbit({ challenges, daily, onFinish }: Props) {
  const [i, setI] = useState(0);
  const [guess, setGuess] = useState<{ lat: number; lng: number } | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [hint, setHint] = useState(false);
  const [view, setView] = useState<ViewKind>(challenges[0].view);
  const [results, setResults] = useState<{ label: string; score: number }[]>([]);
  const c = challenges[i];
  const km = guess && revealed ? haversineKm(guess, c.coords) : 0;
  const score = guess ? scoreOrbit(haversineKm(guess, c.coords), hint) : 0;

  const next = () => {
    const done = [...results, { label: c.name, score }];
    if (i + 1 >= challenges.length) onFinish(done.reduce((s, r) => s + r.score, 0), done);
    else { setResults(done); setI(i + 1); setGuess(null); setRevealed(false); setHint(false); setView(challenges[i + 1].view); }
  };

  const targetPins = useMemo(() => revealed ? [{ at: c.coords, color: "#37d67a", id: "true" }] : [], [revealed, c]);
  const guessPins = useMemo(() => [
    ...(guess ? [{ at: guess, color: "#ff5c39", id: "guess" }] : []),
    ...(revealed ? [{ at: c.coords, color: "#37d67a", id: "true" }] : []),
  ], [guess, revealed, c]);

  return (
    <section className="mx-auto w-full max-w-6xl px-4 pb-16 pt-6 sm:px-6" data-testid="orbit-game">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="chip accent-orbit">{daily ? "DAILY ORBIT" : "PRACTICE ORBIT"}</span>
        <span className="text-sm text-[var(--muted)]">Round {i + 1} of {challenges.length}</span>
        <span className="ml-auto flex gap-1.5" role="group" aria-label="Imagery view">
          {(Object.keys(VIEW_LABEL) as ViewKind[]).map((v) => (
            <button key={v} disabled={daily} onClick={() => setView(v)} aria-pressed={view === v}
              className={`chipbtn ${view === v ? "chipbtn-on" : ""} ${daily && view !== v ? "opacity-40" : ""}`} title={daily ? "Daily rounds fix one view per round" : VIEW_LABEL[v]}>
              {VIEW_LABEL[v]}
            </button>
          ))}
        </span>
      </div>
      <div className="grid gap-4 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <div className="overflow-hidden rounded-2xl border border-black/10 dark:border-white/10">
            <MapView key={`t-${c.id}-${view}`} view={view} center={c.coords} zoom={VIEW_ZOOM[view]} pins={targetPins} testId="orbit-target-map" className="h-[380px] w-full sm:h-[460px]" />
          </div>
          <p className="mt-2 text-sm text-[var(--muted)]">{VIEW_LABEL[view]} imagery - pan and zoom freely. {daily ? `This round uses ${VIEW_LABEL[c.view]}.` : "Switch views to triangulate."}</p>
        </div>
        <div className="lg:col-span-2">
          <div className="overflow-hidden rounded-2xl border border-black/10 dark:border-white/10">
            <MapView key={`g-${revealed ? c.id : "guess"}`} view={revealed ? "street" : "street"} center={revealed ? c.coords : { lat: 20, lng: 0 }} zoom={revealed ? 4 : 1}
              pins={guessPins} line={revealed && guess ? [guess, c.coords] : null} interactivePin={!revealed} onPin={setGuess} testId="orbit-guess-map" className="h-[300px] w-full sm:h-[360px]" />
          </div>
          <p className="mt-2 text-sm text-[var(--muted)]">{revealed ? "Your pin (orange) vs the real-globe pin (green)." : "Click anywhere on the world map to drop your pin."}</p>
          {hint && <p className="mt-3 rounded-xl bg-[var(--panel)] px-4 py-3 text-sm">Continent: <strong>{c.continent}</strong>. Note: using a hint caps this round at 800 points.</p>}
        </div>
      </div>
      <div className="mt-6 flex flex-wrap items-center gap-3">
        {!revealed && !hint && <button className="btn-ghost" onClick={() => setHint(true)}>Reveal continent hint</button>}
        {!revealed
          ? <button className="btn-primary ml-auto" disabled={!guess} onClick={() => setRevealed(true)} data-testid="orbit-submit">Submit guess</button>
          : <>
              <p className="text-lg"><strong>{c.name}</strong> - {fmtKm(km)} away. <span className="score-big">{score}</span> / 1000</p>
              <p className="w-full text-sm text-[var(--muted)]">{c.blurb} Coordinates {c.coords.lat.toFixed(3)}, {c.coords.lng.toFixed(3)}.</p>
              <button className="btn-primary ml-auto" onClick={next} data-testid="orbit-next">{i + 1 >= challenges.length ? "See results" : "Next round"}</button>
            </>}
      </div>
      <div className="mt-6 flex gap-1.5" aria-hidden>{challenges.map((_, k) => <span key={k} className={`h-1.5 flex-1 rounded ${k < results.length ? "bg-emerald-500" : k === i ? "bg-[var(--accent)]" : "bg-black/15 dark:bg-white/15"}`} />)}</div>
    </section>
  );
}
