import { Suspense, lazy, useState } from "react";
import { COUNTRIES } from "../content";
import { haversineKm, normalizeAnswer, scoreChallenge } from "../engine/scoring";
import type { LatLng } from "../engine/types";
const MapView = lazy(() => import("../components/MapView"));
import type { Answer, MajorityChallenge, OriginChallenge, ScaleChallenge } from "../engine/types";
import { Progress, Shell } from "./shared";
import type { Scorer } from "./Orbit";

type Done = (total: number, rounds: { label: string; score: number }[]) => void;
interface GameProps { daily: boolean; onFinish: Done; scorer?: Scorer }
const countryMap = new Map(COUNTRIES.map((c) => [c.code, c]));

function useRounds<T extends { id: string }>(items: T[], onFinish: Done) {
  const [i, setI] = useState(0); const [res, setRes] = useState<{ label: string; score: number }[]>([]);
  const advance = (label: string, score: number) => {
    const done = [...res, { label, score }];
    if (i + 1 >= items.length) onFinish(done.reduce((s, r) => s + r.score, 0), done);
    else { setRes(done); setI(i + 1); }
  };
  return { i, advance, c: items[i] };
}

/** Log-scale track showing guess vs correct answer. Handles zero/negative guesses by pinning them to the low end. */
function ScaleViz({ guess, answer, unit }: { guess: number; answer: number; unit: string }) {
  const lo = Math.log10(Math.max(Math.min(guess > 0 ? guess : answer, answer) / 10, 1e-9));
  const hi = Math.log10(Math.max(guess, answer) * 10);
  const pos = (v: number) => `${Math.min(100, Math.max(0, ((Math.log10(Math.max(v, 10 ** lo)) - lo) / (hi - lo)) * 100))}%`;
  const err = answer !== 0 ? Math.abs(guess - answer) / Math.abs(answer) * 100 : Math.abs(guess);
  return (
    <div className="mt-5" data-testid="scale-viz">
      <div className="relative h-2.5 rounded-full bg-black/20 dark:bg-white/30">
        <span className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--panel)] bg-[var(--muted)]" style={{ left: pos(guess) }} title={`Your estimate: ${guess.toLocaleString()} ${unit}`} />
        <span className="absolute top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rotate-45 rounded-[4px] border-2 border-[var(--panel)] bg-[var(--c-scale)]" style={{ left: pos(answer) }} title={`Correct: ${answer.toLocaleString()} ${unit}`} />
      </div>
      <p className="mt-2 text-center text-xs text-[var(--muted)]">
        <span className="mr-1 inline-block h-2.5 w-2.5 rotate-45 rounded-[3px] bg-[var(--c-scale)] align-middle" /> Correct: <strong className="text-[var(--ink)]">{answer.toLocaleString()} {unit}</strong>
        <span className="mx-3">·</span>
        <span className="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-[var(--muted)] align-middle" /> You: <strong className="text-[var(--ink)]">{guess.toLocaleString()} {unit}</strong>
        <span className="tnum mx-3">·</span><span className="tnum">{err.toFixed(1)}% error</span>
      </p>
    </div>
  );
}

export function ScaleGame({ items, daily, onFinish, scorer }: { items: ScaleChallenge[] } & GameProps) {
  const { i, advance, c } = useRounds(items, onFinish);
  const [val, setVal] = useState(""); const [revealed, setRevealed] = useState(false); const [score, setScore] = useState(0);
  const [answer, setAnswer] = useState<number | null>(null); const [busy, setBusy] = useState(false);
  const submit = async () => {
    const v = Number(val.replace(",", ".")); const ans: Answer = { kind: "number", value: v };
    if (scorer) { setBusy(true); try { const r = await scorer(ans); setScore(r.score); setAnswer(typeof r.reveal.answer === "number" ? r.reveal.answer : null); } catch { const l = scoreChallenge(c, ans, countryMap); setScore(l.score); } setBusy(false); }
    else { const r = scoreChallenge(c, ans, countryMap); setScore(r.score); }
    setRevealed(true);
  };
  const next = () => { setVal(""); setRevealed(false); setAnswer(null); advance(c.question, score); };
  return (
    <Shell kicker={daily ? "DAILY SCALE" : "PRACTICE SCALE"} accent="accent-scale" title={c.question}>
      <p className="mt-2 text-sm text-[var(--muted)]">{c.category} - answer in {c.unit}. Reference year {c.year}. Source: {c.source}.</p>
      <form className="mt-6 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); if (!revealed) void submit(); }}>
        <input className="input" inputMode="decimal" placeholder={`e.g. estimate in ${c.unit}`} value={val} disabled={revealed}
          onChange={(e) => setVal(e.target.value)} data-testid="scale-input" aria-label="Your estimate" />
        {!revealed ? <button className="btn-primary" disabled={!val || busy} data-testid="scale-submit">{busy ? "Scoring…" : "Submit estimate"}</button>
          : <button type="button" className="btn-primary" onClick={next}>{i + 1 >= items.length ? "See results" : "Next question"}</button>}
      </form>
      {revealed && <>
        <p className="mt-5 text-lg">Correct: <strong>{(answer ?? c.answer).toLocaleString()} {c.unit}</strong> ({c.year}). You scored <span className="score-big">{score}</span> / 1000.</p>
        <ScaleViz guess={Number(val.replace(",", ".")) || 0} answer={answer ?? c.answer} unit={c.unit} />
      </>}
      <Progress done={i + (revealed ? 1 : 0)} total={items.length} />
    </Shell>
  );
}

export function OriginGame({ items, daily, onFinish, scorer }: { items: OriginChallenge[] } & GameProps) {
  const { i, advance, c } = useRounds(items, onFinish);
  const [code, setCode] = useState(""); const [revealed, setRevealed] = useState(false); const [score, setScore] = useState(0); const [label, setLabel] = useState("");
  const [expl, setExpl] = useState(""); const [busy, setBusy] = useState(false);
  const [pin, setPin] = useState<LatLng | null>(null);
  // Clicking the map picks the listed country whose centroid is nearest the pin; the selector stays authoritative.
  const pickFromMap = (at: LatLng) => {
    setPin(at);
    let best = ""; let bestKm = Infinity;
    for (const x of COUNTRIES) {
      if (x.lat === undefined || x.lng === undefined) continue;
      const km = haversineKm(at, { lat: x.lat, lng: x.lng });
      if (km < bestKm) { bestKm = km; best = x.code; }
    }
    if (best) setCode(best);
  };
  const submit = async () => {
    const ans: Answer = { kind: "country", code };
    if (scorer) { setBusy(true); try { const r = await scorer(ans); setScore(r.score); setLabel(String(r.reveal.label ?? "")); setExpl(String(r.reveal.explanation ?? "")); } catch { const l = scoreChallenge(c, ans, countryMap); setScore(l.score); setLabel(l.label); setExpl(l.detail); } setBusy(false); }
    else { const r = scoreChallenge(c, ans, countryMap); setScore(r.score); setLabel(r.label); setExpl(r.detail); }
    setRevealed(true);
  };
  return (
    <Shell kicker={daily ? "DAILY ORIGIN" : "PRACTICE ORIGIN"} accent="accent-origin" title={c.question}>
      <p className="mt-2 text-sm text-[var(--muted)]">Subject: {c.subject} - judging {c.kind.toLowerCase()} (not modern production). Click the map or use the selector to pick the country of origin.</p>
      <div className="mt-4 overflow-hidden rounded-2xl border border-black/10 dark:border-white/10">
        <Suspense fallback={<p className="p-6 text-sm text-[var(--muted)]">Loading map…</p>}>
          <MapView view="street" center={pin ?? { lat: 20, lng: 0 }} zoom={pin ? 3 : 1} pins={pin ? [{ at: pin, color: "#0f766e", id: "origin-pin" }] : []} interactivePin={!revealed} onPin={pickFromMap} testId="origin-map" className="h-[280px] w-full" />
        </Suspense>
      </div>
      {pin && !revealed && <p className="mt-2 text-sm text-[var(--muted)]">Pin at {pin.lat.toFixed(1)}, {pin.lng.toFixed(1)} - nearest listed country: <strong className="text-[var(--ink)]">{countryMap.get(code)?.name ?? "—"}</strong>. Adjust with the selector if needed.</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        <select className="input" value={code} disabled={revealed} onChange={(e) => setCode(e.target.value)} data-testid="origin-select" aria-label="Country of origin">
          <option value="">Choose a country…</option>
          {COUNTRIES.map((x) => <option key={x.code} value={x.code}>{x.name}</option>)}
        </select>
        {!revealed ? <button className="btn-primary" disabled={!code || busy} onClick={() => void submit()} data-testid="origin-submit">{busy ? "Scoring…" : "Submit origin"}</button>
          : <button className="btn-primary" onClick={() => { setCode(""); setPin(null); setRevealed(false); setExpl(""); advance(c.subject, score); }}>{i + 1 >= items.length ? "See results" : "Next item"}</button>}
      </div>
      {revealed && <div className="mt-5 rounded-xl bg-[var(--panel)] p-4"><p className="text-lg">{label} - <span className="score-big">{score}</span> / 1000</p><p className="mt-1 text-sm text-[var(--muted)]">{expl || c.explanation}</p></div>}
      <Progress done={i + (revealed ? 1 : 0)} total={items.length} />
    </Shell>
  );
}

export function MajorityGame({ items, daily, onFinish, scorer }: { items: MajorityChallenge[] } & GameProps) {
  const { i, advance, c } = useRounds(items, onFinish);
  const [val, setVal] = useState(""); const [revealed, setRevealed] = useState(false); const [score, setScore] = useState(0); const [detail, setDetail] = useState("");
  const [dist, setDist] = useState<{ canonical: string; share: number }[]>([]); const [busy, setBusy] = useState(false);
  const submit = async () => {
    const ans: Answer = { kind: "text", value: val };
    if (scorer) { setBusy(true); try { const r = await scorer(ans); setScore(r.score); setDist(Array.isArray(r.reveal.distribution) ? r.reveal.distribution as { canonical: string; share: number }[] : []); setDetail(typeof r.reveal.canonical === "string" ? `${r.reveal.canonical} was given by ${Math.round(Number(r.reveal.share ?? 0) * 100)}% of seeded respondents.` : "That answer was outside the accepted set for this seeded round."); } catch { const l = scoreChallenge(c, ans, countryMap); setScore(l.score); setDetail(l.detail); } setBusy(false); }
    else { const r = scoreChallenge(c, ans, countryMap); setScore(r.score); setDetail(r.detail); }
    setRevealed(true);
  };
  const shown = dist.length ? dist : c.answers;
  const maxShare = Math.max(...shown.map((a) => a.share), 0.01);
  const mineNorm = normalizeAnswer(val);
  const isMine = (canonical: string) => {
    const local = c.answers.find((a) => a.canonical === canonical);
    return normalizeAnswer(canonical) === mineNorm || (local?.aliases.some((al) => normalizeAnswer(al) === mineNorm) ?? false);
  };
  return (
    <Shell kicker={`${daily ? "DAILY" : "PRACTICE"} MAJORITY - ${c.variant.toUpperCase()}`} accent="accent-majority" title={c.prompt}>
      <p className="mt-2 text-sm text-[var(--muted)]">{c.variant === "majority" ? "Aim for the answer most people give." : "Aim for a valid answer few people give."} One answer, no peeking at anyone else's.</p>
      <form className="mt-6 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); if (!revealed && val.trim()) void submit(); }}>
        <input className="input" placeholder="Your answer" value={val} disabled={revealed} onChange={(e) => setVal(e.target.value)} data-testid="majority-input" aria-label="Your answer" maxLength={60} />
        {!revealed ? <button className="btn-primary" disabled={!val.trim() || busy} data-testid="majority-submit">{busy ? "Scoring…" : "Submit answer"}</button>
          : <button type="button" className="btn-primary" onClick={() => { setVal(""); setRevealed(false); setDist([]); advance(c.prompt, score); }}>{i + 1 >= items.length ? "See results" : "Next question"}</button>}
      </form>
      {revealed && <>
        <p className="mt-5 text-lg"><span className="score-big">{score}</span> / 1000. {detail}</p>
        <div className="mt-4 space-y-2">
          {[...shown].sort((a, b) => b.share - a.share).map((a) => (
            <div key={a.canonical} className={`flex items-center gap-3 text-sm ${isMine(a.canonical) ? "font-bold" : ""}`}>
              <span className="w-32 shrink-0 truncate">{a.canonical}{isMine(a.canonical) ? " · you" : ""}</span>
              <span className="h-3 rounded" style={{ width: `${Math.max(3, (a.share / maxShare) * 100)}%`, maxWidth: "55%", background: "var(--c-majority)", opacity: isMine(a.canonical) ? 1 : 0.35 + (a.share / maxShare) * 0.5 }} />
              <span className="tnum text-[var(--muted)]">{Math.round(a.share * 100)}%</span>
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs text-[var(--muted)]">Seeded respondent baseline. Every submitted answer also counts toward the live global distribution on the server.</p>
      </>}
      <Progress done={i + (revealed ? 1 : 0)} total={items.length} />
    </Shell>
  );
}
