import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { COUNTRIES } from "../content";
import { roomWsUrl, toServerAnswer } from "../api";
import type { Answer, ModeId } from "../engine/types";
import { Progress, Shell, fmtKm } from "./shared";
const OrbitSingle = lazy(() => import("./OrbitSingle"));

export interface RoomPlayer { id: string; name: string }
interface RevealResult { user: string; user_id: string; score: number; reveal: Record<string, unknown> }
type Phase = "lobby" | "playing" | "waiting" | "revealed" | "final";

interface Props { code: string; game: ModeId; isHost?: boolean; onExit: () => void }

export default function Room({ code, game, isHost: initialIsHost, onExit }: Props) {
  const wsRef = useRef<WebSocket | null>(null);
  const [players, setPlayers] = useState<RoomPlayer[]>([]);
  const [lobbyGame, setLobbyGame] = useState<ModeId | null>(null);
  const [phase, setPhase] = useState<Phase>("lobby");
  const [challenge, setChallenge] = useState<Record<string, unknown> | null>(null);
  const [round, setRound] = useState(0);
  const [rounds, setRounds] = useState(0);
  const [me, setMe] = useState("");
  const [isHost, setIsHost] = useState(Boolean(initialIsHost));
  const [waiting, setWaiting] = useState("");
  const [results, setResults] = useState<RevealResult[]>([]);
  const [standings, setStandings] = useState<Record<string, number>>({});
  const [final, setFinal] = useState<Record<string, number> | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let intentional = false;
    const ws = new WebSocket(roomWsUrl(code));
    wsRef.current = ws;
    ws.onopen = () => { if (!intentional) setError(""); };
    ws.onmessage = (e) => {
      let m: Record<string, unknown>;
      try { m = JSON.parse(String(e.data)); } catch { return; }
      switch (m.type) {
        case "welcome": setMe(String(m.user_id)); setIsHost(Boolean(m.is_host)); break;
        case "lobby": setPlayers(m.players as RoomPlayer[]); setRounds(Number(m.rounds)); if (typeof m.game === "string") setLobbyGame(m.game as ModeId); break;
        case "round": setChallenge(m.challenge as Record<string, unknown>); setRound(Number(m.round)); setResults([]); setPhase("playing"); break;
        case "waiting": setWaiting(`${m.submitted}/${m.players} answers in`); setPhase((p) => (p === "playing" ? "waiting" : p)); break;
        case "reveal": {
          const rs = m.results as RevealResult[];
          setResults(rs);
          setStandings(m.standings as Record<string, number>);
          setPhase("revealed");
          break;
        }
        case "final": setFinal(m.scores as Record<string, number>); setPhase("final"); break;
      }
    };
    ws.onerror = () => { if (!intentional) setError("Room connection failed - is the API running?"); };
    ws.onclose = () => { if (!intentional && phase !== "final") setError((v) => v || "Disconnected from room."); };
    return () => { intentional = true; ws.close(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  const send = (type: string, answer?: Answer) =>
    wsRef.current?.send(JSON.stringify({ type, ...(answer ? { answer: toServerAnswer(answer) } : {}) }));

  const effectiveGame = lobbyGame ?? game;
  const myResult = results.find((r) => r.user_id === me);
  const reveal = (myResult?.reveal ?? {}) as Record<string, unknown>;
  const nameOf = (id: string) => players.find((p) => p.id === id)?.name ?? results.find((r) => r.user_id === id)?.user ?? id.slice(0, 8);
  const board = Object.entries(final ?? standings).sort((a, b) => b[1] - a[1]);

  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-16 pt-8 sm:px-6" data-testid="room-screen">
      <div className="flex flex-wrap items-center gap-2">
        <span className="chip accent-orbit">ROOM {code}</span>
        <span className="text-sm text-[var(--muted)]">{players.length} player{players.length === 1 ? "" : "s"} in lobby</span>
        <button className="btn-ghost ml-auto" onClick={onExit}>Leave room</button>
      </div>
      {error && <p className="mt-4 rounded-xl bg-red-500/10 px-4 py-3 text-sm text-red-600 dark:text-red-400" role="alert">{error}</p>}

      <section className="card mt-4 p-5" aria-label="Players">
        <h2 className="font-semibold">Players</h2>
        <ul className="mt-2 flex flex-wrap gap-2 text-sm">
          {players.map((p) => <li key={p.id} className="chipbtn">{p.name}{p.id === me ? " (you)" : ""}</li>)}
          {!players.length && <li className="text-[var(--muted)]">Connecting…</li>}
        </ul>
      </section>

      {phase === "lobby" && (
        <div className="mt-6">
          <p className="text-sm text-[var(--muted)]">{rounds} rounds of {effectiveGame}. Share code <strong>{code}</strong> with friends.</p>
          {isHost
            ? <button className="btn-primary mt-4" disabled={players.length < 1} onClick={() => send("start")} data-testid="room-start">Start game</button>
            : <p className="mt-4 text-sm">Waiting for the host to start…</p>}
        </div>
      )}

      {(phase === "playing" || phase === "waiting") && challenge && (
        <RoundWidget key={`${round}-${String(challenge.id)}`} game={effectiveGame} challenge={challenge} done={phase === "waiting"} waiting={waiting}
          onSubmit={(a) => { send("submit", a); setPhase("waiting"); }} />
      )}

      {phase === "revealed" && (
        <section className="mt-6" data-testid="room-reveal">
          <p className="text-lg">You scored <span className="score-big">{myResult?.score ?? 0}</span> / 1000{waiting ? ` · ${waiting}` : ""}</p>
          <RevealDetail game={effectiveGame} reveal={reveal} challenge={challenge} />
          <ul className="mt-4 divide-y divide-[var(--line)] text-sm">
            {results.map((r) => <li key={r.user_id} className="flex justify-between py-2"><span className={r.user_id === me ? "font-semibold" : "text-[var(--muted)]"}>{r.user}{r.user_id === me ? " (you)" : ""}</span><strong>{r.score}</strong></li>)}
          </ul>
          {isHost
            ? <button className="btn-primary mt-5" onClick={() => send("next")} data-testid="room-next">{round >= rounds ? "See final standings" : "Next round"}</button>
            : <p className="mt-5 text-sm text-[var(--muted)]">Waiting for the host to continue…</p>}
        </section>
      )}

      {phase === "final" && (
        <section className="mt-6" data-testid="room-final">
          <h2 className="text-2xl font-semibold">Final standings</h2>
          <ol className="mt-4 divide-y divide-[var(--line)]">
            {board.map(([id, score], i) => <li key={id} className="flex justify-between py-3"><span className="text-[var(--muted)]">#{i + 1} {nameOf(id)}{id === me ? " (you)" : ""}</span><strong>{score.toLocaleString()}</strong></li>)}
          </ol>
          <button className="btn-primary mt-6" onClick={onExit}>Back home</button>
        </section>
      )}
    </main>
  );
}

function RoundWidget({ game, challenge, done, waiting, onSubmit }: { game: ModeId; challenge: Record<string, unknown>; done: boolean; waiting: string; onSubmit: (a: Answer) => void }) {
  const [val, setVal] = useState("");
  const [code2, setCode2] = useState("");
  if (game === "orbit") {
    return <Suspense fallback={<p className="p-8">Loading maps…</p>}><OrbitSingle challenge={challenge} done={done} waiting={waiting} onSubmit={onSubmit} /></Suspense>;
  }
  if (game === "scale") return (
    <Shell kicker="ROOM SCALE" accent="accent-scale" title={String(challenge.question ?? "")}>
      <p className="mt-2 text-sm text-[var(--muted)]">{String(challenge.category)} - answer in {String(challenge.unit)}. Reference year {String(challenge.year)}. Source: {String(challenge.source)}.</p>
      <form className="mt-6 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); if (!done) onSubmit({ kind: "number", value: Number(val.replace(",", ".")) }); }}>
        <input className="input" inputMode="decimal" placeholder={`e.g. estimate in ${String(challenge.unit)}`} value={val} disabled={done} onChange={(e) => setVal(e.target.value)} data-testid="room-scale-input" aria-label="Your estimate" />
        {!done ? <button className="btn-primary" disabled={!val} data-testid="room-scale-submit">Submit estimate</button> : <span className="text-sm text-[var(--muted)]">Answer sent{waiting ? ` · ${waiting}` : ""}</span>}
      </form>
    </Shell>
  );
  if (game === "origin") return (
    <Shell kicker="ROOM ORIGIN" accent="accent-origin" title={String(challenge.question ?? "")}>
      <p className="mt-2 text-sm text-[var(--muted)]">Subject: {String(challenge.subject)} - judging {String(challenge.kind).toLowerCase()}. Pick the country of origin.</p>
      <div className="mt-6 flex flex-wrap gap-2">
        <select className="input" value={code2} disabled={done} onChange={(e) => setCode2(e.target.value)} data-testid="room-origin-select" aria-label="Country of origin">
          <option value="">Choose a country…</option>
          {COUNTRIES.map((x) => <option key={x.code} value={x.code}>{x.name}</option>)}
        </select>
        {!done ? <button className="btn-primary" disabled={!code2} onClick={() => onSubmit({ kind: "country", code: code2 })} data-testid="room-origin-submit">Submit origin</button> : <span className="text-sm text-[var(--muted)]">Answer sent{waiting ? ` · ${waiting}` : ""}</span>}
      </div>
    </Shell>
  );
  return (
    <Shell kicker={`ROOM MAJORITY - ${String(challenge.variant).toUpperCase()}`} accent="accent-majority" title={String(challenge.prompt ?? "")}>
      <p className="mt-2 text-sm text-[var(--muted)]">{challenge.variant === "rarity" ? "Aim for a valid answer few people give." : "Aim for the answer most people give."}</p>
      <form className="mt-6 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); if (!done && val.trim()) onSubmit({ kind: "text", value: val }); }}>
        <input className="input" placeholder="Your answer" value={val} disabled={done} onChange={(e) => setVal(e.target.value)} data-testid="room-majority-input" aria-label="Your answer" maxLength={60} />
        {!done ? <button className="btn-primary" disabled={!val.trim()} data-testid="room-majority-submit">Submit answer</button> : <span className="text-sm text-[var(--muted)]">Answer sent{waiting ? ` · ${waiting}` : ""}</span>}
      </form>
      <Progress done={done ? 1 : 0} total={1} />
    </Shell>
  );
}

function RevealDetail({ game, reveal, challenge }: { game: ModeId; reveal: Record<string, unknown>; challenge: Record<string, unknown> | null }) {
  if (!Object.keys(reveal).length) return null;
  if (game === "scale") return <p className="mt-2 text-lg">Correct: <strong>{Number(reveal.answer).toLocaleString()} {String(reveal.unit ?? challenge?.unit ?? "")}</strong></p>;
  if (game === "origin") return <p className="mt-2"><span className="font-semibold">{String(reveal.label)}</span> - {String(reveal.explanation ?? "")}{Array.isArray(reveal.exactNames) && reveal.exactNames.length ? ` Exact: ${(reveal.exactNames as string[]).join(", ")}.` : ""}</p>;
  if (game === "majority") {
    const dist = (reveal.distribution as { canonical: string; share: number }[] | undefined) ?? [];
    const top = Math.max(...dist.map((d) => d.share), 0.01);
    return <div className="mt-3 space-y-2">{[...dist].sort((a, b) => b.share - a.share).map((d) => (
      <div key={d.canonical} className="flex items-center gap-3 text-sm"><span className="w-28 shrink-0 truncate">{d.canonical}</span><span className="h-3 rounded" style={{ width: `${Math.max(3, (d.share / top) * 100)}%`, maxWidth: "55%", background: "var(--c-majority)" }} /><span className="tnum">{Math.round(d.share * 100)}%</span></div>
    ))}</div>;
  }
  if (game === "orbit") return <p className="mt-2 text-lg"><strong>{String(reveal.name ?? "")}</strong> - {fmtKm(Number(reveal.distanceKm ?? 0))} away. <span className="text-sm text-[var(--muted)]">{String(reveal.blurb ?? "")}</span></p>;
  return null;
}
