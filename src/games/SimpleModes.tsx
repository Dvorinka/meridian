import { Suspense, lazy, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { COUNTRIES } from "../content";
import { haversineKm, normalizeAnswer, scaleError, scoreChallenge } from "../engine/scoring";
import type { Answer, LatLng, MajorityChallenge, ModeId, OriginChallenge, ScaleChallenge } from "../engine/types";
import CountryPicker from "../components/CountryPicker";
import CrowdGrid from "../components/CrowdGrid";
import ScaleRuler, { inWords, parseEstimate } from "../components/ScaleRuler";
import { GameRail, Reading } from "../components/ui";
import type { MapPin } from "../components/MapView";
import type { Done, Scorer } from "./Orbit";
const MapView = lazy(() => import("../components/MapView"));

interface GameProps { daily: boolean; onFinish: Done; scorer?: Scorer; onExit: () => void }
type Row = { label: string; score: number };
export const countryMap = new Map(COUNTRIES.map((c) => [c.code, c]));
const countryByName = new Map(COUNTRIES.map((c) => [c.name.toLowerCase(), c]));

function useRounds<T>(items: T[], onFinish: Done) {
  const [i, setI] = useState(0);
  const [res, setRes] = useState<Row[]>([]);
  const advance = (label: string, score: number) => {
    const done = [...res, { label, score }];
    if (i + 1 >= items.length) onFinish(done.reduce((s, r) => s + r.score, 0), done);
    else { setRes(done); setI(i + 1); }
  };
  return { i, res, advance, c: items[i], last: i + 1 >= items.length };
}

/** Shared frame for the text-led games: rail, a meta line, the question set large, then the instrument. */
export function Stage({ mode, rail, meta, question, children }: { mode: ModeId; rail: ReactNode; meta: ReactNode; question: string; children: ReactNode }) {
  return (
    <div data-mode={mode}>
      {rail}
      <main className="wrap pb-24 pt-8 sm:pt-14">
        <p className="tag">{meta}</p>
        <h1 className="question mt-4 max-w-[24ch] text-[clamp(30px,5.2vw,64px)]">{question}</h1>
        {children}
      </main>
    </div>
  );
}

/** Score block used by every reveal. */
export function RoundScore({ score, children, action }: { score: number; children: ReactNode; action: ReactNode }) {
  return (
    <div className="panel reveal-in mt-6 grid gap-5 p-5 sm:grid-cols-[1fr_auto] sm:items-end sm:p-7">
      <div className="min-w-0">{children}</div>
      <div className="flex items-end justify-between gap-6 sm:flex-col sm:items-end">
        <p className="text-right"><Reading value={score} max={1000} className="text-[64px] sm:text-[84px]" /><span className="block text-sm text-[var(--muted)]">of 1,000</span></p>
        {action}
      </div>
    </div>
  );
}

const railLabel = (daily: boolean, i: number, n: number) => `${daily ? "Daily" : "Practice"}, ${i + 1} of ${n}`;

export function ScaleGame({ items, daily, onFinish, scorer, onExit }: { items: ScaleChallenge[] } & GameProps) {
  const { i, res, advance, c, last } = useRounds(items, onFinish);
  const [text, setText] = useState("");
  const [revealed, setRevealed] = useState(false);
  const [score, setScore] = useState(0);
  const [answer, setAnswer] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const value = parseEstimate(text);

  const submit = async () => {
    if (value == null || busy || revealed) return;
    const ans: Answer = { kind: "number", value };
    if (scorer) {
      setBusy(true);
      try { const r = await scorer(ans); setScore(r.score); setAnswer(typeof r.reveal.answer === "number" ? r.reveal.answer : null); }
      catch { setScore(scoreChallenge(c, ans, countryMap).score); }
      setBusy(false);
    } else setScore(scoreChallenge(c, ans, countryMap).score);
    setRevealed(true);
  };
  const truth = answer ?? c.answer;
  const ratio = value && truth ? value / truth : 0;
  const verdict = !value || !truth ? "" : Math.abs(ratio - 1) < 0.02 ? "Practically exact." : ratio > 1 ? `${ratio < 10 ? ratio.toFixed(1) : Math.round(ratio).toLocaleString("en-US")}x too high.` : `${1 / ratio < 10 ? (1 / ratio).toFixed(1) : Math.round(1 / ratio).toLocaleString("en-US")}x too low.`;
  const scores = [...res.map((r) => r.score), ...(revealed ? [score] : [])];

  return (
    <Stage mode="scale" question={c.question} meta={`${c.category}, ${c.year} figure, source: ${c.source}`}
      rail={<GameRail mode="scale" label={railLabel(daily, i, items.length)} scores={scores} total={items.length} current={i} onExit={onExit} />}>
      <p className="mt-3 text-lg text-[var(--muted)]">Answer in <strong className="font-semibold text-[var(--ink)]">{c.unit}</strong>. Drag the tape or type a number.</p>
      <div className="mt-8">
        <ScaleRuler key={c.id} value={value} onChange={(v) => setText(String(v))} disabled={revealed} answer={revealed ? truth : null} unit={c.unit} />
      </div>
      <form className="mt-4 grid gap-3 sm:grid-cols-[1fr_minmax(0,300px)_auto] sm:items-center" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <p className="min-w-0 text-[var(--muted)]" aria-live="polite">
          {value != null ? <><span className="tnum text-2xl font-medium text-[var(--ink)]">{inWords(value)}</span> {c.unit}</> : "No estimate yet"}
        </p>
        <input className="field" inputMode="decimal" placeholder="Or type it: 1.2m, 82.5, 4 billion" value={text} disabled={revealed}
          onChange={(e) => setText(e.target.value)} data-testid="scale-input" aria-label={`Your estimate in ${c.unit}`} />
        {!revealed && <button className="btn btn-mode btn-lg" disabled={value == null || busy} data-testid="scale-submit">{busy ? "Scoring" : "Lock in estimate"}</button>}
      </form>
      {text && value == null && <p className="mt-2 text-sm text-[var(--bad)]">Use digits, optionally with k, m or bn. For example 1.2m.</p>}
      {revealed && (
        <RoundScore score={score} action={<button className="btn btn-mode" autoFocus onClick={() => { setText(""); setRevealed(false); setAnswer(null); advance(c.question, score); }}>{last ? "See results" : "Next question"}</button>}>
          <p className="text-sm text-[var(--muted)]">The answer</p>
          <p className="headline tnum mt-1 text-3xl sm:text-4xl">{truth.toLocaleString("en-US")} <span className="text-xl text-[var(--muted)]">{c.unit}</span></p>
          <p className="mt-3 text-[var(--ink-2)]">You said {value != null ? inWords(value) : "nothing"}. {verdict} <span className="tnum text-[var(--muted)]">{value != null ? `${(scaleError(value, truth) * 100).toLocaleString("en-US", { maximumFractionDigits: 1 })}% off.` : ""}</span></p>
          <p className="mt-1 text-sm text-[var(--muted)]">{c.year} figure from {c.source}.</p>
        </RoundScore>
      )}
    </Stage>
  );
}

const ORIGIN_LABEL: Record<string, string> = { EXACT: "Exact country", REGION: "Right region", CONTINENT: "Right continent", MISS: "Not this time" };
export const nearestCountry = (at: LatLng) => {
  let best = ""; let bestKm = Infinity;
  for (const x of COUNTRIES) {
    if (x.lat === undefined || x.lng === undefined) continue;
    const km = haversineKm(at, { lat: x.lat, lng: x.lng });
    if (km < bestKm) { bestKm = km; best = x.code; }
  }
  return best;
};

export function OriginGame({ items, daily, onFinish, scorer, onExit }: { items: OriginChallenge[] } & GameProps) {
  const { i, res, advance, c, last } = useRounds(items, onFinish);
  const [code, setCode] = useState("");
  const [pin, setPin] = useState<LatLng | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [score, setScore] = useState(0);
  const [label, setLabel] = useState("");
  const [expl, setExpl] = useState("");
  const [exactNames, setExactNames] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!code || busy || revealed) return;
    const ans: Answer = { kind: "country", code };
    const local = () => { const l = scoreChallenge(c, ans, countryMap); setScore(l.score); setLabel(l.label); setExpl(l.detail); setExactNames(c.exact.map((x) => countryMap.get(x)?.name ?? x)); };
    if (scorer) {
      setBusy(true);
      try { const r = await scorer(ans); setScore(r.score); setLabel(String(r.reveal.label ?? "")); setExpl(String(r.reveal.explanation ?? "")); setExactNames(Array.isArray(r.reveal.exactNames) ? r.reveal.exactNames as string[] : []); }
      catch { local(); }
      setBusy(false);
    } else local();
    setRevealed(true);
  };

  const picked = countryMap.get(code);
  const from = pin ?? (picked?.lat !== undefined ? { lat: picked.lat, lng: picked.lng as number } : null);
  const truthC = exactNames.map((n) => countryByName.get(n.toLowerCase())).find((x) => x?.lat !== undefined);
  const truthAt = truthC ? { lat: truthC.lat as number, lng: truthC.lng as number } : null;
  const pins = useMemo<MapPin[]>(() => [
    ...(from ? [{ at: from, kind: "pick" as const, id: "pick" }] : []),
    ...(revealed && truthAt ? [{ at: truthAt, kind: "true" as const, id: "true" }] : []),
  ], [from?.lat, from?.lng, revealed, truthAt?.lat, truthAt?.lng]); // eslint-disable-line react-hooks/exhaustive-deps
  const arc = useMemo<[LatLng, LatLng] | null>(() => (revealed && from && truthAt && (from.lat !== truthAt.lat || from.lng !== truthAt.lng) ? [from, truthAt] : null), [revealed, from?.lat, from?.lng, truthAt?.lat, truthAt?.lng]); // eslint-disable-line react-hooks/exhaustive-deps
  const scores = [...res.map((r) => r.score), ...(revealed ? [score] : [])];

  return (
    <Stage mode="origin" question={c.question} meta={`${c.subject}, judged on ${c.kind.toLowerCase()}`}
      rail={<GameRail mode="origin" label={railLabel(daily, i, items.length)} scores={scores} total={items.length} current={i} onExit={onExit} />}>
      <p className="mt-3 max-w-2xl text-lg text-[var(--muted)]">Origin means {c.kind.toLowerCase()} here, not where it is made today. Click the map or type the country.</p>
      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="map-frame h-[42svh] min-h-[280px] rounded-[22px] border border-[var(--line)] lg:h-[480px]">
          <Suspense fallback={<p className="p-6 text-sm text-[var(--muted)]">Loading map</p>}>
            <MapView key={`o-${c.id}`} view="guess" center={{ lat: 25, lng: 15 }} zoom={0.9} pins={pins} arc={arc} interactivePin={!revealed}
              onPin={(at) => { setPin(at); const n = nearestCountry(at); if (n) setCode(n); }} testId="origin-map" />
          </Suspense>
        </div>
        <div className="flex flex-col gap-4">
          <div className="flex gap-2">
            <CountryPicker key={c.id} countries={COUNTRIES} value={code} onChange={(v) => { setCode(v); setPin(null); }} disabled={revealed} testId="origin-select" />
            {!revealed && <button className="btn btn-mode btn-lg shrink-0" disabled={!code || busy} onClick={() => void submit()} data-testid="origin-submit">{busy ? "Scoring" : "Lock in"}</button>}
          </div>
          {!revealed && <p className="text-sm text-[var(--muted)]">{picked ? <>Your answer: <strong className="text-[var(--ink)]">{picked.name}</strong>{pin ? ", the listed country nearest your pin." : "."}</> : "Exact country scores 1,000. The right region scores 600, the right continent 300."}</p>}
          {revealed && (
            <div className="panel reveal-in p-5 sm:p-6" data-testid="origin-reveal">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="headline text-2xl">{ORIGIN_LABEL[label] ?? label}</p>
                  {exactNames.length > 0 && <p className="mt-1 text-[var(--muted)]">Answer: <strong className="text-[var(--ink)]">{exactNames.join(", ")}</strong></p>}
                </div>
                <p className="text-right"><Reading value={score} max={1000} className="text-6xl" /><span className="block text-sm text-[var(--muted)]">of 1,000</span></p>
              </div>
              <p className="mt-3 text-[var(--ink-2)]">{expl || c.explanation}</p>
              <button className="btn btn-mode mt-5" autoFocus onClick={() => { setCode(""); setPin(null); setRevealed(false); setExpl(""); setExactNames([]); advance(c.subject, score); }}>{last ? "See results" : "Next item"}</button>
            </div>
          )}
        </div>
      </div>
    </Stage>
  );
}

export function MajorityGame({ items, daily, onFinish, scorer, onExit }: { items: MajorityChallenge[] } & GameProps) {
  const { i, res, advance, c, last } = useRounds(items, onFinish);
  const [val, setVal] = useState("");
  const [revealed, setRevealed] = useState(false);
  const [score, setScore] = useState(0);
  const [mine, setMine] = useState<string | null>(null);
  const [dist, setDist] = useState<{ canonical: string; share: number }[]>([]);
  const [busy, setBusy] = useState(false);
  const rarity = c.variant === "rarity";

  const localMatch = () => { const n = normalizeAnswer(val); return c.answers.find((a) => a.aliases.some((al) => normalizeAnswer(al) === n))?.canonical ?? null; };
  const submit = async () => {
    if (!val.trim() || busy || revealed) return;
    const ans: Answer = { kind: "text", value: val };
    if (scorer) {
      setBusy(true);
      try {
        const r = await scorer(ans); setScore(r.score);
        setDist(Array.isArray(r.reveal.distribution) ? r.reveal.distribution as { canonical: string; share: number }[] : []);
        setMine(typeof r.reveal.canonical === "string" ? r.reveal.canonical : null);
      } catch { setScore(scoreChallenge(c, ans, new Map()).score); setMine(localMatch()); }
      setBusy(false);
    } else { setScore(scoreChallenge(c, ans, new Map()).score); setMine(localMatch()); }
    setRevealed(true);
  };
  const shown = dist.length ? dist : c.answers;
  const myShare = shown.find((a) => a.canonical === mine)?.share;
  const scores = [...res.map((r) => r.score), ...(revealed ? [score] : [])];

  return (
    <Stage mode="majority" question={c.prompt} meta={rarity ? "Rarity: the rarer your valid answer, the more it scores" : "Majority: score by matching the crowd"}
      rail={<GameRail mode="majority" label={railLabel(daily, i, items.length)} scores={scores} total={items.length} current={i} onExit={onExit} />}>
      <p className="mt-3 text-lg text-[var(--muted)]">{rarity ? "Think of a valid answer few people would give." : "Give the answer you think most people would give."} One answer, and nobody's are visible until you lock in.</p>
      <form className="mt-8 flex max-w-2xl flex-col gap-3 sm:flex-row" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <input className="field text-lg" style={{ minHeight: 56 }} placeholder="Your answer" value={val} disabled={revealed} onChange={(e) => setVal(e.target.value)} data-testid="majority-input" aria-label="Your answer" maxLength={60} autoFocus />
        {!revealed && <button className="btn btn-mode btn-lg" disabled={!val.trim() || busy} data-testid="majority-submit">{busy ? "Scoring" : "Lock in answer"}</button>}
      </form>
      {revealed && (
        <RoundScore score={score} action={<button className="btn btn-mode" autoFocus onClick={() => { setVal(""); setRevealed(false); setDist([]); setMine(null); advance(c.prompt, score); }}>{last ? "See results" : "Next question"}</button>}>
          <p className="headline text-2xl">{mine ? `${mine}: ${Math.round((myShare ?? 0) * 100)}% gave this` : "Not on the accepted list"}</p>
          <p className="mt-1 mb-6 text-[var(--muted)]">{mine ? (rarity ? "Fewer people with you means more points." : "More people with you means more points.") : "Valid answers come from a moderated list, so typos and off-topic answers score zero."}</p>
          <CrowdGrid answers={shown} mine={mine} rarity={rarity} />
        </RoundScore>
      )}
    </Stage>
  );
}
