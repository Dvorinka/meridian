import { Suspense, lazy, useState } from "react";
import { COUNTRIES } from "../content";
import { haversineKm, scoreChallenge } from "../engine/scoring";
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
      {revealed && <p className="mt-5 text-lg">Correct: <strong>{(answer ?? c.answer).toLocaleString()} {c.unit}</strong> ({c.year}). You scored <span className="score-big">{score}</span> / 1000.</p>}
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
            <div key={a.canonical} className="flex items-center gap-3 text-sm">
              <span className="w-28 shrink-0 truncate">{a.canonical}</span>
              <span className="h-3 rounded bg-[var(--accent)]" style={{ width: `${Math.max(3, (a.share / maxShare) * 100)}%`, opacity: 0.35 + (a.share / maxShare) * 0.65 }} />
              <span className="text-[var(--muted)]">{Math.round(a.share * 100)}%</span>
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs text-[var(--muted)]">Seeded respondent distribution for this prototype round. Global distributions accumulate from real play in Phase 3.</p>
      </>}
      <Progress done={i + (revealed ? 1 : 0)} total={items.length} />
    </Shell>
  );
}
