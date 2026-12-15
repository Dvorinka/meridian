import { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import { COUNTRIES } from "../content";
import { roomWsUrl, toServerAnswer } from "../api";
import type { Answer, LatLng, ModeId } from "../engine/types";
import CountryPicker from "../components/CountryPicker";
import CrowdGrid from "../components/CrowdGrid";
import ScaleRuler, { inWords, parseEstimate } from "../components/ScaleRuler";
import { Avatar, MODE_NAME, Mark, Reading, fmtKm } from "../components/ui";
import type { MapPin } from "../components/MapView";
import { nearestCountry } from "./SimpleModes";
const OrbitSingle = lazy(() => import("./OrbitSingle"));
const MapView = lazy(() => import("../components/MapView"));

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
  const [copied, setCopied] = useState(false);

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
        case "round": setChallenge(m.challenge as Record<string, unknown>); setRound(Number(m.round)); setResults([]); setWaiting(""); setPhase("playing"); break;
        case "waiting": setWaiting(`${m.submitted} of ${m.players} answers in`); setPhase((p) => (p === "playing" ? "waiting" : p)); break;
        case "reveal": setResults(m.results as RevealResult[]); setStandings(m.standings as Record<string, number>); setPhase("revealed"); break;
        case "final": setFinal(m.scores as Record<string, number>); setPhase("final"); break;
      }
    };
    ws.onerror = () => { if (!intentional) setError("Room connection failed. Check that the server is running, then rejoin."); };
    ws.onclose = () => { if (!intentional) setError((v) => v || "Disconnected from the room. Rejoin with the same code."); };
    return () => { intentional = true; ws.close(); };
  }, [code]);

  const send = (type: string, answer?: Answer) => wsRef.current?.send(JSON.stringify({ type, ...(answer ? { answer: toServerAnswer(answer) } : {}) }));
  const mode = lobbyGame ?? game;
  const myResult = results.find((r) => r.user_id === me);
  const nameOf = (id: string) => players.find((p) => p.id === id)?.name ?? results.find((r) => r.user_id === id)?.user ?? id.slice(0, 8);
  const board = Object.entries(final ?? standings).sort((a, b) => b[1] - a[1]);
  const top = Math.max(1, ...board.map(([, s]) => s));
  const copy = () => { navigator.clipboard?.writeText(code).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1600); }).catch(() => undefined); };

  return (
    <div data-mode={mode} data-testid="room-screen">
      <div className="sticky top-0 z-40 border-b border-[var(--line)] bg-[color-mix(in_srgb,var(--bg)_90%,transparent)] backdrop-blur-md">
        <div className="wrap flex h-14 items-center gap-4">
          <button className="flex items-center gap-2" onClick={onExit} aria-label="Leave room"><Mark size={24} /><span className="hidden text-sm font-medium sm:inline">Leave room</span></button>
          <p className="min-w-0"><span className="headline text-[17px]">{MODE_NAME[mode]} room</span> <span className="text-sm text-[var(--muted)]">{code}</span></p>
          <p className="tnum ml-auto text-sm text-[var(--muted)]">{phase === "lobby" ? `${players.length} of 8 players` : `Round ${round} of ${rounds}`}</p>
        </div>
      </div>
      <main className="wrap pb-24 pt-8 sm:pt-12">
        {error && <p className="panel mb-6 border-[var(--bad)] px-5 py-4 text-[var(--bad)]" role="alert">{error}</p>}

        {phase === "lobby" && (
          <section className="grid gap-10 lg:grid-cols-[1.2fr_1fr]">
            <div>
              <p className="tag">Room code</p>
              <button onClick={copy} className="display mt-3 block text-left text-[clamp(56px,13vw,148px)] tracking-[0.04em]" title="Copy code" data-testid="room-code">{code}</button>
              <p className="mt-4 text-lg text-[var(--muted)]">{copied ? "Copied. Send it to your friends." : "Tap the code to copy it. Friends join from the home page."}</p>
              <p className="mt-2 text-[var(--muted)]">{rounds || 5} rounds of {MODE_NAME[mode]}. Everyone gets the same challenge at the same moment.</p>
              <div className="mt-8">
                {isHost
                  ? <button className="btn btn-mode btn-lg" disabled={players.length < 1} onClick={() => send("start")} data-testid="room-start">Start the game</button>
                  : <p className="text-[var(--ink-2)]">The host starts the game when everyone is in.</p>}
              </div>
            </div>
            <div className="panel self-start p-5 sm:p-6" aria-label="Players">
              <p className="headline text-xl">Players</p>
              <ul className="mt-4 space-y-3">
                {players.map((p) => (
                  <li key={p.id} className="reveal-in flex items-center gap-3"><Avatar name={p.name} /><span className="min-w-0 flex-1 truncate">{p.name}</span>{p.id === me && <span className="text-sm text-[var(--muted)]">You</span>}</li>
                ))}
                {!players.length && <li className="text-[var(--muted)]">Connecting to the room</li>}
              </ul>
            </div>
          </section>
        )}

        {(phase === "playing" || phase === "waiting") && challenge && (
          <RoundWidget key={`${round}-${String(challenge.id)}`} game={mode} challenge={challenge} done={phase === "waiting"} waiting={waiting}
            onSubmit={(a) => { send("submit", a); setPhase("waiting"); }} />
        )}

        {phase === "revealed" && (
          <section data-testid="room-reveal">
            <div className="grid gap-8 lg:grid-cols-[1.3fr_1fr]">
              <div className="panel reveal-in p-5 sm:p-7">
                <div className="flex items-start justify-between gap-4">
                  <p className="text-[var(--muted)]">Your score this round</p>
                  <p className="text-right"><Reading value={myResult?.score ?? 0} max={1000} className="text-7xl" /><span className="block text-sm text-[var(--muted)]">of 1,000</span></p>
                </div>
                <div className="mt-4"><RevealDetail game={mode} reveal={myResult?.reveal ?? {}} challenge={challenge} /></div>
              </div>
              <div>
                <p className="headline text-xl">This round</p>
                <ul className="mt-4 space-y-3">
                  {[...results].sort((a, b) => b.score - a.score).map((r) => (
                    <li key={r.user_id} className="flex items-center gap-3">
                      <Avatar name={r.user} size={30} />
                      <span className={`w-28 shrink-0 truncate ${r.user_id === me ? "font-semibold" : ""}`}>{r.user}{r.user_id === me ? " (you)" : ""}</span>
                      <span className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--line)]"><span className="block h-full rounded-full bg-[var(--mode)]" style={{ width: `${r.score / 10}%` }} /></span>
                      <strong className="tnum w-12 text-right">{r.score}</strong>
                    </li>
                  ))}
                </ul>
                <div className="mt-8">
                  {isHost
                    ? <button className="btn btn-mode btn-lg" autoFocus onClick={() => send("next")} data-testid="room-next">{round >= rounds ? "Final standings" : "Next round"}</button>
                    : <p className="text-[var(--muted)]">The host moves everyone to the next round.</p>}
                </div>
              </div>
            </div>
          </section>
        )}

        {phase === "final" && (
          <section data-testid="room-final">
            <p className="tag">Final standings</p>
            {board[0] && <h1 className="display mt-3 text-[clamp(44px,8vw,96px)]">{nameOf(board[0][0])} wins</h1>}
            <ol className="mt-10 max-w-3xl space-y-4">
              {board.map(([id, score], i) => (
                <li key={id} className="reveal-in flex items-center gap-4" style={{ animationDelay: `${i * 90}ms` }}>
                  <span className="tnum w-6 text-[var(--muted)]">{i + 1}</span>
                  <Avatar name={nameOf(id)} />
                  <span className={`w-32 shrink-0 truncate ${id === me ? "font-semibold" : ""}`}>{nameOf(id)}{id === me ? " (you)" : ""}</span>
                  <span className="h-3 flex-1 overflow-hidden rounded-full bg-[var(--line)]"><span className="block h-full rounded-full bg-[var(--mode)]" style={{ width: `${(score / top) * 100}%`, opacity: i === 0 ? 1 : 0.6 }} /></span>
                  <strong className="tnum w-16 text-right">{score.toLocaleString("en-US")}</strong>
                </li>
              ))}
            </ol>
            <button className="btn btn-cta btn-lg mt-10" onClick={onExit}>Back home</button>
          </section>
        )}
      </main>
    </div>
  );
}

function Sent({ waiting }: { waiting: string }) {
  return <p className="reveal-in text-[var(--muted)]" role="status">Answer sent{waiting ? `. ${waiting}.` : ". Waiting for the others."}</p>;
}

function RoundWidget({ game, challenge, done, waiting, onSubmit }: { game: ModeId; challenge: Record<string, unknown>; done: boolean; waiting: string; onSubmit: (a: Answer) => void }) {
  const [text, setText] = useState("");
  const [code2, setCode2] = useState("");
  const [pin, setPin] = useState<LatLng | null>(null);
  const pins = useMemo<MapPin[]>(() => (pin ? [{ at: pin, kind: "pick", id: "pick" }] : []), [pin]);
  if (game === "orbit") return <Suspense fallback={<p className="text-[var(--muted)]">Loading maps</p>}><OrbitSingle challenge={challenge} done={done} waiting={waiting} onSubmit={onSubmit} /></Suspense>;
  const head = (meta: string, q: string) => (<><p className="tag">{meta}</p><h1 className="question mt-4 max-w-[24ch] text-[clamp(30px,5vw,60px)]">{q}</h1></>);

  if (game === "scale") {
    const unit = String(challenge.unit ?? "");
    const value = parseEstimate(text);
    return (
      <section>
        {head(`${String(challenge.category)}, ${String(challenge.year)} figure, source: ${String(challenge.source)}`, String(challenge.question ?? ""))}
        <p className="mt-3 text-lg text-[var(--muted)]">Answer in <strong className="font-semibold text-[var(--ink)]">{unit}</strong>.</p>
        <div className="mt-8"><ScaleRuler value={value} onChange={(v) => setText(String(v))} disabled={done} unit={unit} /></div>
        <form className="mt-4 grid gap-3 sm:grid-cols-[1fr_minmax(0,300px)_auto] sm:items-center" onSubmit={(e) => { e.preventDefault(); if (!done && value != null) onSubmit({ kind: "number", value }); }}>
          <p className="text-[var(--muted)]">{value != null ? <><span className="tnum text-2xl font-medium text-[var(--ink)]">{inWords(value)}</span> {unit}</> : "No estimate yet"}</p>
          <input className="field" inputMode="decimal" placeholder="Or type it: 1.2m" value={text} disabled={done} onChange={(e) => setText(e.target.value)} data-testid="room-scale-input" aria-label="Your estimate" />
          {!done ? <button className="btn btn-mode btn-lg" disabled={value == null} data-testid="room-scale-submit">Lock in</button> : <Sent waiting={waiting} />}
        </form>
      </section>
    );
  }
  if (game === "origin") return (
    <section>
      {head(`${String(challenge.subject)}, judged on ${String(challenge.kind).toLowerCase()}`, String(challenge.question ?? ""))}
      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="map-frame h-[40svh] min-h-[260px] rounded-[22px] border border-[var(--line)] lg:h-[440px]">
          <Suspense fallback={null}>
            <MapView view="guess" center={{ lat: 25, lng: 15 }} zoom={0.9} pins={pins} interactivePin={!done}
              onPin={(at) => { setPin(at); const n = nearestCountry(at); if (n) setCode2(n); }} />
          </Suspense>
        </div>
        <div className="flex flex-col gap-4">
          <div className="flex gap-2">
            <CountryPicker countries={COUNTRIES} value={code2} onChange={(v) => { setCode2(v); setPin(null); }} disabled={done} testId="room-origin-select" />
            {!done && <button className="btn btn-mode btn-lg shrink-0" disabled={!code2} onClick={() => onSubmit({ kind: "country", code: code2 })} data-testid="room-origin-submit">Lock in</button>}
          </div>
          {done && <Sent waiting={waiting} />}
        </div>
      </div>
    </section>
  );
  const rarity = challenge.variant === "rarity";
  return (
    <section>
      {head(rarity ? "Rarity: the rarer your valid answer, the more it scores" : "Majority: score by matching the crowd", String(challenge.prompt ?? ""))}
      <form className="mt-8 flex max-w-2xl flex-col gap-3 sm:flex-row" onSubmit={(e) => { e.preventDefault(); if (!done && text.trim()) onSubmit({ kind: "text", value: text }); }}>
        <input className="field text-lg" style={{ minHeight: 56 }} placeholder="Your answer" value={text} disabled={done} onChange={(e) => setText(e.target.value)} data-testid="room-majority-input" aria-label="Your answer" maxLength={60} autoFocus />
        {!done && <button className="btn btn-mode btn-lg" disabled={!text.trim()} data-testid="room-majority-submit">Lock in answer</button>}
      </form>
      {done && <div className="mt-4"><Sent waiting={waiting} /></div>}
    </section>
  );
}

function RevealDetail({ game, reveal, challenge }: { game: ModeId; reveal: Record<string, unknown>; challenge: Record<string, unknown> | null }) {
  if (!Object.keys(reveal).length) return <p className="text-[var(--muted)]">No answer recorded for you this round.</p>;
  if (game === "scale") {
    const unit = String(reveal.unit ?? challenge?.unit ?? "");
    return <p className="headline tnum text-3xl">{Number(reveal.answer).toLocaleString("en-US")} <span className="text-lg text-[var(--muted)]">{unit}</span><span className="mt-2 block font-sans text-base font-normal text-[var(--muted)]" style={{ fontStretch: "100%" }}>The correct answer</span></p>;
  }
  if (game === "origin") {
    const L: Record<string, string> = { EXACT: "Exact country", REGION: "Right region", CONTINENT: "Right continent", MISS: "Not this time" };
    return <><p className="headline text-2xl">{L[String(reveal.label)] ?? String(reveal.label)}</p>{Array.isArray(reveal.exactNames) && <p className="mt-1 text-[var(--muted)]">Answer: <strong className="text-[var(--ink)]">{(reveal.exactNames as string[]).join(", ")}</strong></p>}<p className="mt-3 text-[var(--ink-2)]">{String(reveal.explanation ?? "")}</p></>;
  }
  if (game === "majority") {
    const dist = (reveal.distribution as { canonical: string; share: number }[] | undefined) ?? [];
    return <CrowdGrid answers={dist} mine={typeof reveal.canonical === "string" ? reveal.canonical : null} rarity={challenge?.variant === "rarity"} />;
  }
  return <><p className="headline text-2xl">{String(reveal.name ?? "")}</p><p className="tnum mt-1 text-[var(--muted)]">{fmtKm(Number(reveal.distanceKm ?? 0))} from your pin</p><p className="mt-3 text-[var(--ink-2)]">{String(reveal.blurb ?? "")}</p></>;
}
