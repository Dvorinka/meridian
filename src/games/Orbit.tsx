import { useMemo, useState } from "react";
import MapView, { VIEW_LABEL, VIEW_ZOOM } from "../components/MapView";
import type { MapPin } from "../components/MapView";
import { GameRail, Reading, fmtKm, useCountUp } from "../components/ui";
import { haversineKm, scoreOrbit } from "../engine/scoring";
import type { Answer, LatLng, OrbitChallenge, ViewKind } from "../engine/types";

export interface RemoteScore { score: number; reveal: Record<string, unknown> }
export type Scorer = (a: Answer) => Promise<RemoteScore>;
export type Done = (total: number, rounds: { label: string; score: number }[]) => void;

interface Props { challenges: OrbitChallenge[]; daily: boolean; onFinish: Done; scorer?: Scorer; onExit: () => void }
interface OrbitReveal { name?: string; coords?: LatLng; blurb?: string; distanceKm?: number }

const WORLD = { lat: 22, lng: 10 };

export default function Orbit({ challenges, daily, onFinish, scorer, onExit }: Props) {
  const [i, setI] = useState(0);
  const [guess, setGuess] = useState<LatLng | null>(null);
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
  const kmShown = useCountUp(revealed ? km : 0, 1100);
  const last = i + 1 >= challenges.length;

  const submit = async () => {
    if (!guess || busy || revealed) return;
    if (scorer) {
      setBusy(true);
      try { const r = await scorer({ kind: "pin", at: guess, hintUsed: hint }); setRemoteScore(r.score); setReveal(r.reveal as OrbitReveal); }
      catch { setReveal(null); setRemoteScore(null); /* local reveal below */ }
      setBusy(false);
    }
    setRevealed(true);
  };
  const next = () => {
    const done = [...results, { label: reveal?.name ?? c.name, score }];
    if (last) return onFinish(done.reduce((s, r) => s + r.score, 0), done);
    setResults(done); setI(i + 1); setGuess(null); setRevealed(false); setReveal(null); setRemoteScore(null); setHint(false); setView(challenges[i + 1].view);
  };

  const pins = useMemo<MapPin[]>(() => [
    ...(guess ? [{ at: guess, kind: "guess" as const, id: "guess" }] : []),
    ...(revealed ? [{ at: trueAt, kind: "true" as const, id: "true" }] : []),
  ], [guess, revealed, trueAt]);
  const arc = useMemo<[LatLng, LatLng] | null>(() => (revealed && guess ? [guess, trueAt] : null), [revealed, guess, trueAt]);
  const scores = [...results.map((r) => r.score), ...(revealed ? [score] : [])];

  return (
    <div data-mode="orbit" data-testid="orbit-game">
      <GameRail mode="orbit" label={`${daily ? "Daily" : "Practice"}, round ${i + 1} of ${challenges.length}`} scores={scores} total={challenges.length} current={i} onExit={onExit} />
      <div className="lg:h-[calc(100dvh-57px)]">
        <div className={`grid lg:h-full ${revealed ? "lg:grid-cols-[minmax(0,1fr)_2px_minmax(0,1.55fr)]" : "lg:grid-cols-[minmax(0,1.55fr)_2px_minmax(0,1fr)]"} lg:transition-[grid-template-columns] lg:duration-700 lg:ease-[cubic-bezier(.2,.8,.2,1)]`}>
          {/* Clue */}
          <section className="map-frame h-[52svh] min-h-[300px] lg:h-full" aria-label="Clue imagery">
            <MapView key={`t-${c.id}-${view}`} view={view} center={c.coords} zoom={VIEW_ZOOM[view]} minZoom={VIEW_ZOOM[view] - 2.5} testId="orbit-target-map" />
            <div className="pointer-events-none absolute inset-x-3 top-3 flex flex-wrap items-start gap-2 sm:inset-x-4 sm:top-4">
              <div className="seg pointer-events-auto" role="group" aria-label="Imagery view">
                {(Object.keys(VIEW_LABEL) as ViewKind[]).map((v) => (
                  <button key={v} disabled={daily && v !== view} onClick={() => setView(v)} aria-pressed={view === v} title={daily ? "Daily rounds use one view each" : undefined}>{VIEW_LABEL[v]}</button>
                ))}
              </div>
            </div>
            <div className="absolute bottom-3 left-3 right-14 sm:bottom-4 sm:left-4">
              {hint
                ? <p className="panel inline-block px-4 py-2.5 text-sm">Continent: <strong>{c.continent}</strong>. This round now tops out at 800.</p>
                : !revealed && <button className="btn btn-sm border border-[var(--line)] bg-[var(--surface)] shadow-[var(--shadow)]" onClick={() => setHint(true)}>Show the continent (max 800)</button>}
            </div>
          </section>
          <div className="meridian hidden lg:block" aria-hidden />
          <div className="h-[2px] bg-[var(--signal)] lg:hidden" aria-hidden />
          {/* Guess */}
          <section className="relative flex flex-col lg:h-full" aria-label="Your guess">
            <div className="map-frame h-[46svh] min-h-[280px] lg:h-full lg:flex-1">
              <MapView key={`g-${i}`} view="guess" center={WORLD} zoom={0.9} pins={pins} arc={arc} interactivePin={!revealed} onPin={setGuess} padBottom={matchMedia("(min-width: 1024px)").matches ? 280 : 70} testId="orbit-guess-map" />
            </div>
            <div className="p-3 lg:absolute lg:inset-x-4 lg:bottom-4 lg:p-0">
              {!revealed ? (
                <div className="panel flex items-center gap-3 p-3 pl-5">
                  <p className="min-w-0 flex-1 text-sm text-[var(--muted)]">{guess ? `Pinned at ${Math.abs(guess.lat).toFixed(1)}°${guess.lat >= 0 ? "N" : "S"}, ${Math.abs(guess.lng).toFixed(1)}°${guess.lng >= 0 ? "E" : "W"}. Click again to move it.` : "Click the map where you think this is."}</p>
                  <button className="btn btn-mode btn-lg shrink-0" disabled={!guess || busy} onClick={() => void submit()} data-testid="orbit-submit">{busy ? "Scoring" : "Lock in guess"}</button>
                </div>
              ) : (
                <div className="panel reveal-in p-5 sm:p-6" data-testid="orbit-reveal">
                  <div className="flex items-end justify-between gap-4">
                    <div className="min-w-0">
                      <p className="headline text-2xl sm:text-3xl">{reveal?.name ?? c.name}</p>
                      <p className="tnum mt-1 text-[var(--muted)]">{fmtKm(kmShown)} from your pin</p>
                    </div>
                    <p className="shrink-0 text-right"><Reading value={score} max={1000} className="text-6xl" /><span className="block text-sm text-[var(--muted)]">of 1,000</span></p>
                  </div>
                  <p className="mt-3 text-sm text-[var(--ink-2)]">{reveal?.blurb ?? c.blurb}</p>
                  <div className="mt-4 flex items-center justify-between gap-3">
                    <p className="tnum text-xs text-[var(--muted)]">{trueAt.lat.toFixed(3)}, {trueAt.lng.toFixed(3)}</p>
                    <button className="btn btn-mode" onClick={next} autoFocus data-testid="orbit-next">{last ? "See results" : "Next place"}</button>
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
