import { Suspense, lazy, useEffect, useMemo, useState } from "react";
import { MAJORITY, ORBIT, ORIGIN, SCALE } from "./content";
import { pickDaily, utcToday } from "./engine/scoring";
import type { Challenge, ModeId } from "./engine/types";
import { DAILY_ROUNDS } from "./engine/types";
import { apiEnabled, createRoom, createSession, fetchLeaderboard, fetchProfile, finishSession, joinRoom, payloadToChallenge, submitAnswer } from "./api";
import type { ApiProfile, LeaderboardEntry } from "./api";
const Orbit = lazy(() => import("./games/Orbit"));
import { MajorityGame, OriginGame, ScaleGame } from "./games/SimpleModes";
import Room from "./games/Room";
import Admin from "./games/Admin";
import Account from "./games/Account";

type Screen = { name: "home" } | { name: "play"; mode: ModeId; daily: boolean; sessionId?: string; remote?: Challenge[] } | { name: "room"; code: string; mode: ModeId; isHost?: boolean } | { name: "admin" } | { name: "account" } | { name: "result"; mode: ModeId; daily: boolean; total: number; rounds: { label: string; score: number }[] };
interface Profile { xp: number; streak: number; lastDay: string; dailyDone: Record<string, number>; best: Record<string, number> }
const KEY = "meridian-profile-v1";
const load = (): Profile => { try { return JSON.parse(localStorage.getItem(KEY) ?? "") as Profile; } catch { return { xp: 0, streak: 0, lastDay: "", dailyDone: {}, best: {} }; } };

/** Decorative per-mode motif. currentColor inherits the card accent class. */
function Motif({ mode }: { mode: ModeId }) {
  const common = "h-11 w-full opacity-70";
  if (mode === "orbit") return (
    <svg className={common} viewBox="0 0 320 44" fill="none" preserveAspectRatio="none" aria-hidden>
      <circle cx="42" cy="22" r="16" stroke="currentColor" strokeWidth="1.5" opacity=".45" />
      <circle cx="42" cy="22" r="9" stroke="currentColor" strokeWidth="1.5" opacity=".7" />
      <path d="M42 2v8M42 34v8M22 22h8M54 22h8" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="42" cy="22" r="2.5" fill="currentColor" />
      <path d="M90 30c40-18 70 6 110-4s60-10 90 2" stroke="currentColor" strokeWidth="1.5" strokeDasharray="3 5" opacity=".6" />
      <circle cx="290" cy="28" r="3" fill="currentColor" opacity=".8" />
    </svg>);
  if (mode === "origin") return (
    <svg className={common} viewBox="0 0 320 44" fill="none" preserveAspectRatio="none" aria-hidden>
      <path d="M16 34c60-26 110 8 170-10 44-13 80-6 118 4" stroke="currentColor" strokeWidth="1.5" strokeDasharray="3 4" opacity=".6" />
      <path d="M292 6c6 0 10 4 10 10 0 7-10 16-10 16s-10-9-10-16c0-6 4-10 10-10Z" stroke="currentColor" strokeWidth="1.5" fill="currentColor" fillOpacity=".15" />
      <circle cx="292" cy="16" r="3" fill="currentColor" />
      <circle cx="36" cy="30" r="3" fill="currentColor" opacity=".7" />
    </svg>);
  if (mode === "scale") return (
    <svg className={common} viewBox="0 0 320 44" fill="none" preserveAspectRatio="none" aria-hidden>
      {[14, 26, 20, 34, 28, 40].map((h, k) => <rect key={k} x={36 + k * 48} y={42 - h} width="22" height={h} rx="3" fill="currentColor" opacity={0.3 + k * 0.12} />)}
      <path d="M24 42h280" stroke="currentColor" strokeWidth="1.5" opacity=".5" />
    </svg>);
  return (
    <svg className={common} viewBox="0 0 320 44" fill="none" preserveAspectRatio="none" aria-hidden>
      {[15, 11, 7].map((h, k) => <rect key={k} x="24" y={6 + k * 13} width={230 - k * 62} height={h - 3} rx="3" fill="currentColor" opacity={0.85 - k * 0.22} />)}
      <circle cx="292" cy="20" r="11" stroke="currentColor" strokeWidth="1.5" opacity=".5" />
    </svg>);
}

const CARDS: { mode: ModeId; title: string; cat: string; accent: string; blurb: string; detail: string }[] = [
  { mode: "orbit", title: "Orbit", cat: "DISCOVER", accent: "accent-orbit", blurb: "Read a place from satellite, night-lights or street imagery. Drop a pin. How close were you?", detail: "Satellite · Night lights · Streets" },
  { mode: "origin", title: "Origin", cat: "DISCOVER", accent: "accent-origin", blurb: "Where does it actually come from? Domestication, invention and production are not the same answer.", detail: "Food · Animals · Inventions · Materials" },
  { mode: "scale", title: "Scale", cat: "ESTIMATE", accent: "accent-scale", blurb: "Populations, river lengths, coffee habits. Estimate the number; percentage error decides.", detail: "Every answer sourced and dated" },
  { mode: "majority", title: "Majority", cat: "THINK", accent: "accent-majority", blurb: "Do not just know the answer - predict everyone else's. Majority rewards the obvious. Rarity rewards the clever.", detail: "Majority and Rarity variants" },
];

export default function App() {
  const [screen, setScreen] = useState<Screen>({ name: "home" });
  const [profile, setProfile] = useState<Profile>(load);
  const [dark, setDark] = useState(() => localStorage.getItem("meridian-theme") === "dark" || (!localStorage.getItem("meridian-theme") && matchMedia("(prefers-color-scheme: dark)").matches));
  useEffect(() => { document.documentElement.classList.toggle("dark", dark); localStorage.setItem("meridian-theme", dark ? "dark" : "light"); }, [dark]);
  const today = utcToday();
  const save = (p: Profile) => { setProfile(p); localStorage.setItem(KEY, JSON.stringify(p)); };
  const [roomMode, setRoomMode] = useState<ModeId>("scale");
  const [joinCode, setJoinCode] = useState("");
  const [roomBusy, setRoomBusy] = useState(false);
  const [roomError, setRoomError] = useState("");
  const [apiProfile, setApiProfile] = useState<ApiProfile | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[] | null>(null);
  const [starting, setStarting] = useState<string | null>(null);

  const refreshApi = () => {
    if (!apiEnabled) return;
    fetchProfile().then(setApiProfile).catch(() => setApiProfile(null));
    fetchLeaderboard().then(setLeaderboard).catch(() => setLeaderboard(null));
  };
  useEffect(refreshApi, []);

  const startPlay = async (mode: ModeId, daily: boolean) => {
    if (apiEnabled) {
      setStarting(`${mode}:${daily ? "daily" : "practice"}`);
      try {
        const s = await createSession(mode, daily ? "daily" : "practice", daily ? today : undefined);
        setStarting(null);
        setScreen({ name: "play", mode, daily, sessionId: s.session_id, remote: s.challenges.map((ch) => payloadToChallenge(mode, ch.payload)) });
        return;
      } catch { setStarting(null); /* ponytail: API down or 409 daily-done -> local fallback below */ }
    }
    setScreen({ name: "play", mode, daily });
  };

  const startRoom = async (join: boolean) => {
    setRoomBusy(true); setRoomError("");
    try {
      if (join) {
        const c = joinCode.trim().toUpperCase();
        if (c.length < 4) { setRoomError("Enter the room code from your host."); setRoomBusy(false); return; }
        const r = await joinRoom(c);
        setScreen({ name: "room", code: r.code, mode: roomMode });
      } else {
        const r = await createRoom(roomMode);
        setScreen({ name: "room", code: r.code, mode: roomMode, isHost: true });
      }
    } catch { setRoomError(join ? "Room not found - check the code and that the host still has it open." : "Could not create a room - is the API running?"); }
    setRoomBusy(false);
  };

  const finish = async (mode: ModeId, daily: boolean, localTotal: number, rounds: { label: string; score: number }[], sessionId?: string) => {
    let total = localTotal;
    if (sessionId) {
      try { total = (await finishSession(sessionId)).total; refreshApi(); } catch { /* keep local total */ }
    }
    const p = { ...profile, xp: profile.xp + Math.round(total / 10), dailyDone: { ...profile.dailyDone }, best: { ...profile.best } };
    if ((p.best[mode] ?? 0) < total) p.best[mode] = total;
    if (daily) {
      p.dailyDone[`${mode}:${today}`] = total;
      if (p.lastDay !== today) { p.streak = p.lastDay === new Date(Date.now() - 864e5).toISOString().slice(0, 10) ? p.streak + 1 : 1; p.lastDay = today; }
    }
    save(p); setScreen({ name: "result", mode, daily, total, rounds });
  };

  const dailySets = useMemo(() => ({
    orbit: pickDaily(ORBIT, today, "orbit", DAILY_ROUNDS.orbit),
    origin: pickDaily(ORIGIN, today, "origin", DAILY_ROUNDS.origin),
    scale: pickDaily(SCALE, today, "scale", DAILY_ROUNDS.scale),
    majority: pickDaily(MAJORITY, today, "majority", DAILY_ROUNDS.majority),
  }), [today]);
  const practiseSets = useMemo(() => ({
    orbit: [...ORBIT].sort(() => Math.random() - 0.5).slice(0, 5),
    origin: [...ORIGIN].sort(() => Math.random() - 0.5).slice(0, 5),
    scale: [...SCALE].sort(() => Math.random() - 0.5).slice(0, 5),
    majority: [...MAJORITY].sort(() => Math.random() - 0.5).slice(0, 7),
  }), [screen]);

  const gameEl = (screen: Extract<Screen, { name: "play" }>) => {
    const { mode, daily, sessionId, remote } = screen;
    const done = (t: number, r: { label: string; score: number }[]) => void finish(mode, daily, t, r, sessionId);
    const scorer = sessionId ? async (a: Parameters<typeof submitAnswer>[1]) => submitAnswer(sessionId, a) : undefined;
    const pick = <T,>(local: T[]): T[] => (remote as T[] | undefined) ?? local;
    if (mode === "orbit") return <Suspense key={daily ? "d" : "p"} fallback={<p className="p-8">Loading maps…</p>}><Orbit challenges={pick(daily ? dailySets.orbit : practiseSets.orbit)} daily={daily} onFinish={done} scorer={scorer} /></Suspense>;
    if (mode === "scale") return <ScaleGame key="s" items={pick(daily ? dailySets.scale : practiseSets.scale)} daily={daily} onFinish={done} scorer={scorer} />;
    if (mode === "origin") return <OriginGame key="o" items={pick(daily ? dailySets.origin : practiseSets.origin)} daily={daily} onFinish={done} scorer={scorer} />;
    return <MajorityGame key="m" items={pick(daily ? dailySets.majority : practiseSets.majority)} daily={daily} onFinish={done} scorer={scorer} />;
  };

  const goSection = (mode: ModeId) => {
    const scroll = () => document.getElementById(`card-${mode}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
    if (screen.name !== "home") { setScreen({ name: "home" }); setTimeout(scroll, 60); } else scroll();
  };

  const dailyTotal = (["orbit", "origin", "scale", "majority"] as ModeId[]).reduce((s, m) => s + (profile.dailyDone[`${m}:${today}`] ?? 0), 0);
  const dailyDoneCount = (["orbit", "origin", "scale", "majority"] as ModeId[]).filter((m) => `${m}:${today}` in profile.dailyDone).length;
  const dateLabel = new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 border-b border-[var(--line)] bg-[var(--bg)]/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:px-6">
          <button onClick={() => setScreen({ name: "home" })} className="text-left" data-testid="brand">
            <span className="text-lg font-bold tracking-[0.22em]">MERIDIAN</span>
            <span className="block text-[10px] tracking-[0.3em] text-[var(--muted)]">FOUR GAMES. EVERY DAY.</span>
          </button>
          <nav className="ml-auto flex items-center gap-1 text-sm" aria-label="Main">
            {([["Discover", "orbit"], ["Estimate", "scale"], ["Think", "majority"]] as const).map(([n, m]) => (
              <button key={n} className="hidden rounded-full px-3 py-1.5 hover:bg-[var(--panel)] sm:block" onClick={() => goSection(m)}>{n}</button>))}
            <button className="rounded-full px-3 py-1.5 hover:bg-[var(--panel)]" onClick={() => setScreen(apiEnabled ? { name: "account" } : { name: "home" })} data-testid="nav-account">{apiProfile?.email && !apiProfile.email.startsWith("guest:") ? apiProfile.name || "Account" : "Profile"}</button>
            {apiEnabled && <button className="rounded-full px-3 py-1.5 hover:bg-[var(--panel)]" onClick={() => setScreen({ name: "admin" })} data-testid="nav-admin">Admin</button>}
            <button className="chipbtn" onClick={() => setDark(!dark)} aria-label="Toggle theme">{dark ? "Light" : "Dark"}</button>
          </nav>
        </div>
      </header>

      {screen.name === "home" && (
        <main className="mx-auto w-full max-w-6xl px-4 pb-16 pt-8 sm:px-6">
          <p className="text-sm text-[var(--muted)]">{dateLabel} - new daily set at 00:00 UTC</p>
          <h1 className="mt-2 max-w-2xl text-4xl font-semibold leading-[1.05] tracking-tight sm:text-6xl">One platform.<br />Four ways to be wrong.</h1>
          <p className="mt-4 max-w-xl text-[var(--muted)]">Short daily games in geography, origins, numbers and thinking like everyone else. Two to five minutes each. No account needed to play today.</p>

          <div className="mt-8 grid gap-3 sm:grid-cols-3">
            <div className="card p-5"><p className="text-xs tracking-[0.2em] text-[var(--muted)]">TODAY</p><p className="mt-1 text-3xl font-bold"><span className="tnum">{dailyTotal.toLocaleString()}</span> <span className="text-base font-medium text-[var(--muted)]">/ 22,000</span></p><div className="mt-3 h-1.5 rounded-full bg-black/10 dark:bg-white/15" role="img" aria-label={`${dailyDoneCount} of 4 daily sets complete`}><div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${(dailyDoneCount / 4) * 100}%` }} /></div><p className="mt-2 text-sm text-[var(--muted)]">{dailyDoneCount} of 4 daily sets complete</p></div>
            <div className="card p-5"><p className="text-xs tracking-[0.2em] text-[var(--muted)]">STREAK</p><p className="mt-1 text-3xl font-bold"><span className="tnum">{apiProfile?.streak ?? profile.streak}</span> day{(apiProfile?.streak ?? profile.streak) === 1 ? "" : "s"}</p><p className="mt-3 text-sm text-[var(--muted)]">Finish any daily set to keep it alive</p></div>
            <div className="card p-5"><p className="text-xs tracking-[0.2em] text-[var(--muted)]">{apiProfile?.email && !apiProfile.email.startsWith("guest:") ? "LEVEL PROGRESS" : apiProfile ? "LEVEL PROGRESS (SERVER GUEST)" : "LEVEL PROGRESS (LOCAL GUEST)"}</p><p className="mt-1 text-3xl font-bold"><span className="tnum">{apiProfile?.xp ?? profile.xp}</span> XP</p><p className="mt-3 text-sm text-[var(--muted)]">{apiProfile ? `Best this week saved server-side${apiProfile.best.orbit ? ` · Orbit ${apiProfile.best.orbit.toLocaleString()}` : ""}` : "Set VITE_API_URL to sync profile to the server"}</p></div>
          </div>

          <div className="mt-10 grid gap-4 sm:grid-cols-2">
            {CARDS.map((c) => {
              const doneToday = profile.dailyDone[`${c.mode}:${today}`];
              return (
                <article key={c.mode} id={`card-${c.mode}`} className="card scroll-mt-24 p-6">
                  <div className={c.accent}><Motif mode={c.mode} /></div>
                  <div className="mt-2 flex items-center gap-2"><span className="text-[11px] font-bold tracking-[0.2em] text-[var(--muted)]">{c.cat}</span><span className={`chip ${c.accent}`}>{c.title.toUpperCase()}</span>
                    {doneToday !== undefined && <span className="tnum ml-auto text-sm font-semibold text-emerald-600 dark:text-emerald-400">{doneToday.toLocaleString()} today</span>}</div>
                  <h2 className="mt-3 text-2xl font-semibold tracking-tight">{c.title}</h2>
                  <p className="mt-1 min-h-12 text-[var(--muted)]">{c.blurb}</p>
                  <p className="text-xs text-[var(--muted)]">{c.detail} - {DAILY_ROUNDS[c.mode]} rounds daily</p>
                  <div className="mt-5 flex flex-wrap gap-2">
                    <button className="btn-primary" disabled={doneToday !== undefined || starting !== null} onClick={() => void startPlay(c.mode, true)} data-testid={`play-${c.mode}-daily`}>
                      {doneToday !== undefined ? "Daily complete" : starting === `${c.mode}:daily` ? "Starting…" : `Play today's ${c.title}`}</button>
                    <button className="btn-ghost" disabled={starting !== null} onClick={() => void startPlay(c.mode, false)} data-testid={`play-${c.mode}-practice`}>{starting === `${c.mode}:practice` ? "Starting…" : "Practice"}</button>
                  </div>
                </article>
              );
            })}
          </div>

          <section className="card mt-8 p-6" data-testid="multiplayer">
            <h2 className="text-lg font-semibold">Play with friends</h2>
            {apiEnabled ? <>
              <p className="mt-1 max-w-2xl text-sm text-[var(--muted)]">Create a room, share the 6-letter code, and race through the same rounds live. Everyone answers, then scores reveal together.</p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <span className="text-sm text-[var(--muted)]" id="room-mode-label">Mode</span>
                <span className="flex gap-1.5" role="group" aria-labelledby="room-mode-label">
                  {(["orbit", "origin", "scale", "majority"] as ModeId[]).map((m) => (
                    <button key={m} className={`chipbtn ${roomMode === m ? "chipbtn-on" : ""}`} onClick={() => setRoomMode(m)} aria-pressed={roomMode === m} data-testid={`room-mode-${m}`}>{m[0].toUpperCase() + m.slice(1)}</button>
                  ))}
                </span>
                <button className="btn-primary" disabled={roomBusy} onClick={() => void startRoom(false)} data-testid="room-create">{roomBusy ? "Opening…" : "Create room"}</button>
              </div>
              <form className="mt-3 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); void startRoom(true); }}>
                <input className="input uppercase" placeholder="Room code" value={joinCode} onChange={(e) => setJoinCode(e.target.value)} data-testid="room-join-code" aria-label="Room code" maxLength={10} />
                <button className="btn-ghost" disabled={roomBusy || !joinCode.trim()} data-testid="room-join">Join room</button>
              </form>
              {roomError && <p className="mt-3 text-sm text-red-600 dark:text-red-400" role="alert">{roomError}</p>}
            </> : <p className="mt-1 max-w-2xl text-sm text-[var(--muted)]">Multiplayer rooms need the API - set <code>VITE_API_URL</code> (see <code>.env.example</code>) and restart the dev server.</p>}
          </section>

          <section className="card mt-8 p-6" data-testid="leaderboard">
            <h2 className="text-lg font-semibold">Today&apos;s leaderboard</h2>
            {leaderboard ? (
              leaderboard.length ? <ol className="mt-3 divide-y divide-[var(--line)] text-sm">{leaderboard.slice(0, 5).map((e) => <li key={e.rank} className="flex justify-between py-2"><span className="text-[var(--muted)]">#{e.rank} {e.name}</span><strong className="tnum">{e.score.toLocaleString()}</strong></li>)}</ol>
                : <p className="mt-1 text-sm text-[var(--muted)]">No finished daily sessions yet today.</p>
            ) : <p className="mt-1 max-w-2xl text-sm text-[var(--muted)]">{apiEnabled ? "Leaderboard unavailable right now - local play still works." : "Set VITE_API_URL (see .env.example) for server-scored play and live leaderboards. Multiplayer rooms arrive in the next slice."}</p>}
          </section>
        </main>
      )}

      {screen.name === "play" && gameEl(screen)}
      {screen.name === "room" && <Room code={screen.code} game={screen.mode} isHost={screen.isHost} onExit={() => setScreen({ name: "home" })} />}
      {screen.name === "admin" && <Admin />}
      {screen.name === "account" && <Account profile={apiProfile} onAuthChange={refreshApi} />}

      {screen.name === "result" && (
        <main className="mx-auto w-full max-w-2xl px-4 pb-16 pt-10 sm:px-6" data-testid="result-screen">
          <span className="chip accent-orbit">{screen.daily ? "DAILY COMPLETE" : "PRACTICE COMPLETE"}</span>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight">{screen.mode[0].toUpperCase() + screen.mode.slice(1)}: <span className="tnum">{screen.total.toLocaleString()}</span> <span className="text-lg text-[var(--muted)]">/ {DAILY_ROUNDS[screen.mode] * 1000}</span></h1>
          <div className="mt-4 h-2.5 rounded-full bg-black/10 dark:bg-white/15" role="img" aria-label={`Total score ${screen.total} of ${DAILY_ROUNDS[screen.mode] * 1000}`}>
            <div className="h-full rounded-full transition-all" style={{ width: `${Math.min(100, (screen.total / (DAILY_ROUNDS[screen.mode] * 1000)) * 100)}%`, background: `var(--c-${screen.mode})` }} />
          </div>
          <ul className="mt-6 space-y-3">
            {screen.rounds.map((r, i) => (
              <li key={i} className="flex items-center gap-3">
                <span className="w-48 shrink-0 truncate text-sm text-[var(--muted)] sm:w-64">{r.label}</span>
                <span className="h-2 flex-1 rounded-full bg-black/15 dark:bg-white/20"><span className="block h-full rounded-full" style={{ width: `${r.score / 10}%`, background: `var(--c-${screen.mode})` }} /></span>
                <strong className="tnum w-14 shrink-0 text-right">{r.score.toLocaleString()}</strong>
              </li>))}
          </ul>
          <div className="mt-8 flex flex-wrap gap-2">
            <button className="btn-primary" onClick={() => setScreen({ name: "home" })}>Back home</button>
            <button className="btn-ghost" disabled={starting !== null} onClick={() => void startPlay(screen.mode, false)}>Practice again</button>
            <button className="btn-ghost" onClick={() => { const txt = `Meridian ${screen.mode} ${today}: ${screen.total}/${DAILY_ROUNDS[screen.mode] * 1000}`; navigator.clipboard?.writeText(txt).catch(() => undefined); }}>Copy result</button>
          </div>
        </main>
      )}
      <footer className="border-t border-[var(--line)] py-6 text-center text-xs text-[var(--muted)]">Imagery: Esri World Imagery - NASA GIBS VIIRS City Lights - © OpenStreetMap contributors. Daily sets reset 00:00 UTC.</footer>
    </div>
  );
}
