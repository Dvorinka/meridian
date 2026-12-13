import { useState } from "react";
import { COUNTRIES } from "../content";
import { scoreChallenge } from "../engine/scoring";
import type { MajorityChallenge, OriginChallenge, ScaleChallenge } from "../engine/types";
import { Progress, Shell } from "./shared";

type Done = (total: number, rounds: { label: string; score: number }[]) => void;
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

export function ScaleGame({ items, daily, onFinish }: { items: ScaleChallenge[]; daily: boolean; onFinish: Done }) {
  const { i, advance, c } = useRounds(items, onFinish);
  const [val, setVal] = useState(""); const [revealed, setRevealed] = useState(false); const [score, setScore] = useState(0);
  const submit = () => { const v = Number(val.replace(",", ".")); const r = scoreChallenge(c, { kind: "number", value: v }, countryMap); setScore(r.score); setRevealed(true); };
  const next = () => { setVal(""); setRevealed(false); advance(c.question, score); };
  return (
    <Shell kicker={daily ? "DAILY SCALE" : "PRACTICE SCALE"} accent="accent-scale" title={c.question}>
      <p className="mt-2 text-sm text-[var(--muted)]">{c.category} - answer in {c.unit}. Reference year {c.year}. Source: {c.source}.</p>
      <form className="mt-6 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); if (!revealed) submit(); }}>
        <input className="input" inputMode="decimal" placeholder={`e.g. estimate in ${c.unit}`} value={val} disabled={revealed}
          onChange={(e) => setVal(e.target.value)} data-testid="scale-input" aria-label="Your estimate" />
        {!revealed ? <button className="btn-primary" disabled={!val} data-testid="scale-submit">Submit estimate</button>
          : <button type="button" className="btn-primary" onClick={next}>{i + 1 >= items.length ? "See results" : "Next question"}</button>}
      </form>
      {revealed && <p className="mt-5 text-lg">Correct: <strong>{c.answer.toLocaleString()} {c.unit}</strong> ({c.year}). You scored <span className="score-big">{score}</span> / 1000.</p>}
      <Progress done={i + (revealed ? 1 : 0)} total={items.length} />
    </Shell>
  );
}

export function OriginGame({ items, daily, onFinish }: { items: OriginChallenge[]; daily: boolean; onFinish: Done }) {
  const { i, advance, c } = useRounds(items, onFinish);
  const [code, setCode] = useState(""); const [revealed, setRevealed] = useState(false); const [score, setScore] = useState(0); const [label, setLabel] = useState("");
  const submit = () => { const r = scoreChallenge(c, { kind: "country", code }, countryMap); setScore(r.score); setLabel(r.label); setRevealed(true); };
  return (
    <Shell kicker={daily ? "DAILY ORIGIN" : "PRACTICE ORIGIN"} accent="accent-origin" title={c.question}>
      <p className="mt-2 text-sm text-[var(--muted)]">Subject: {c.subject} - judging {c.kind.toLowerCase()} (not modern production). Pick the country of origin.</p>
      <div className="mt-6 flex flex-wrap gap-2">
        <select className="input" value={code} disabled={revealed} onChange={(e) => setCode(e.target.value)} data-testid="origin-select" aria-label="Country of origin">
          <option value="">Choose a country…</option>
          {COUNTRIES.map((x) => <option key={x.code} value={x.code}>{x.name}</option>)}
        </select>
        {!revealed ? <button className="btn-primary" disabled={!code} onClick={submit} data-testid="origin-submit">Submit origin</button>
          : <button className="btn-primary" onClick={() => { setCode(""); setRevealed(false); advance(c.subject, score); }}>{i + 1 >= items.length ? "See results" : "Next item"}</button>}
      </div>
      {revealed && <div className="mt-5 rounded-xl bg-[var(--panel)] p-4"><p className="text-lg">{label} - <span className="score-big">{score}</span> / 1000</p><p className="mt-1 text-sm text-[var(--muted)]">{c.explanation}</p></div>}
      <Progress done={i + (revealed ? 1 : 0)} total={items.length} />
    </Shell>
  );
}

export function MajorityGame({ items, daily, onFinish }: { items: MajorityChallenge[]; daily: boolean; onFinish: Done }) {
  const { i, advance, c } = useRounds(items, onFinish);
  const [val, setVal] = useState(""); const [revealed, setRevealed] = useState(false); const [score, setScore] = useState(0); const [detail, setDetail] = useState("");
  const submit = () => { const r = scoreChallenge(c, { kind: "text", value: val }, countryMap); setScore(r.score); setDetail(r.detail); setRevealed(true); };
  const maxShare = Math.max(...c.answers.map((a) => a.share));
  return (
    <Shell kicker={`${daily ? "DAILY" : "PRACTICE"} MAJORITY - ${c.variant.toUpperCase()}`} accent="accent-majority" title={c.prompt}>
      <p className="mt-2 text-sm text-[var(--muted)]">{c.variant === "majority" ? "Aim for the answer most people give." : "Aim for a valid answer few people give."} One answer, no peeking at anyone else's.</p>
      <form className="mt-6 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); if (!revealed && val.trim()) submit(); }}>
        <input className="input" placeholder="Your answer" value={val} disabled={revealed} onChange={(e) => setVal(e.target.value)} data-testid="majority-input" aria-label="Your answer" maxLength={60} />
        {!revealed ? <button className="btn-primary" disabled={!val.trim()} data-testid="majority-submit">Submit answer</button>
          : <button type="button" className="btn-primary" onClick={() => { setVal(""); setRevealed(false); advance(c.prompt, score); }}>{i + 1 >= items.length ? "See results" : "Next question"}</button>}
      </form>
      {revealed && <>
        <p className="mt-5 text-lg"><span className="score-big">{score}</span> / 1000. {detail}</p>
        <div className="mt-4 space-y-2">
          {[...c.answers].sort((a, b) => b.share - a.share).map((a) => (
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
