import { useMemo, useState } from "react";
import MapView, { VIEW_LABEL, VIEW_ZOOM } from "../components/MapView";
import { haversineKm, scoreOrbit } from "../engine/scoring";
import type { Answer, LatLng, OrbitChallenge, ViewKind } from "../engine/types";
import { fmtKm } from "./shared";

export interface RemoteScore { score: number; reveal: Record<string, unknown> }
export type Scorer = (a: Answer) => Promise<RemoteScore>;

interface Props { challenges: OrbitChallenge[]; daily: boolean; onFinish: (total: number, rounds: { label: string; score: number }[]) => void; scorer?: Scorer }

interface OrbitReveal { name?: string; coords?: LatLng; blurb?: string; distanceKm?: number }

export default function Orbit({ challenges, daily, onFinish, scorer }: Props) {
  const [i, setI] = useState(0);
  const [guess, setGuess] = useState<{ lat: number; lng: number } | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reveal, setReveal] = useState<OrbitReveal | null>(null);
  const [remoteScore, setRemoteScore] = useState<number | null>(null);
  const [hint, setHint] = useState(false);
  const [view, setView] = useState<ViewKind>(challenges[0].view);
  const [results, setResults] = useState<{ label: string; score: number }[]>([]);
  const c = challenges[i];
  const trueAt = reveal?.coords ?? c.coords;
  const km = guess && revealed ? reveal?.distanceKm ?? haversineKm(guess, trueAt) : 0;
  const score = remoteScore ?? (guess ? scoreOrbit(haversineKm(guess, c.coords), hint) : 0);

  const submit = async () => {
    if (!guess || busy) return;
    if (scorer) {
      setBusy(true);
      try {
        const r = await scorer({ kind: "pin", at: guess, hintUsed: hint });
        setRemoteScore(r.score);
        setReveal(r.reveal as OrbitReveal);
      } catch { /* fall back to local reveal below */ setReveal(null); setRemoteScore(null); }
      setBusy(false);
    }
    setRevealed(true);
  };

  const next = () => {
    const done = [...results, { label: reveal?.name ?? c.name, score }];
    if (i + 1 >= challenges.length) onFinish(done.reduce((s, r) => s + r.score, 0), done);
    else { setResults(done); setI(i + 1); setGuess(null); setRevealed(false); setReveal(null); setRemoteScore(null); setHint(false); setView(challenges[i + 1].view); }
  };

  const targetPins = useMemo(() => revealed ? [{ at: trueAt, color: "#37d67a", id: "true" }] : [], [revealed, trueAt]);
  const guessPins = useMemo(() => [
    ...(guess ? [{ at: guess, color: "#ff5c39", id: "guess" }] : []),
    ...(revealed ? [{ at: trueAt, color: "#37d67a", id: "true" }] : []),
  ], [guess, revealed, trueAt]);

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
            <MapView key={`g-${revealed ? c.id : "guess"}`} view={revealed ? "street" : "street"} center={revealed ? trueAt : { lat: 20, lng: 0 }} zoom={revealed ? 4 : 1}
              pins={guessPins} line={revealed && guess ? [guess, trueAt] : null} interactivePin={!revealed} onPin={setGuess} testId="orbit-guess-map" className="h-[300px] w-full sm:h-[360px]" />
          </div>
          <p className="mt-2 text-sm text-[var(--muted)]">{revealed ? "Your pin (orange) vs the real-globe pin (green)." : "Click anywhere on the world map to drop your pin."}</p>
          {hint && <p className="mt-3 rounded-xl bg-[var(--panel)] px-4 py-3 text-sm">Continent: <strong>{c.continent}</strong>. Note: using a hint caps this round at 800 points.</p>}
        </div>
      </div>
      <div className="actionbar mt-6 flex flex-wrap items-center gap-3">
        {!revealed && !hint && <button className="btn-ghost" onClick={() => setHint(true)}>Reveal continent hint</button>}
        {!revealed
          ? <button className="btn-primary ml-auto" disabled={!guess || busy} onClick={() => void submit()} data-testid="orbit-submit">{busy ? "Scoring…" : "Submit guess"}</button>
          : <>
              <p className="text-lg"><strong>{reveal?.name ?? c.name}</strong> - {fmtKm(km)} away. <span className="score-big">{score}</span> / 1000</p>
              <p className="w-full text-sm text-[var(--muted)]">{reveal?.blurb ?? c.blurb} Coordinates {trueAt.lat.toFixed(3)}, {trueAt.lng.toFixed(3)}.</p>
              <button className="btn-primary ml-auto" onClick={next} data-testid="orbit-next">{i + 1 >= challenges.length ? "See results" : "Next round"}</button>
            </>}
      </div>
      <div className="mt-6 flex gap-1.5" aria-hidden>{challenges.map((_, k) => <span key={k} className={`h-1.5 flex-1 rounded ${k < results.length ? "bg-emerald-500" : k === i ? "bg-[var(--accent)]" : "bg-black/25 dark:bg-white/25"}`} />)}</div>
    </section>
  );
}
