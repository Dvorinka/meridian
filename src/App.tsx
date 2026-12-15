import { Suspense, lazy, useEffect, useMemo, useState } from "react";
import { flushSync } from "react-dom";
import { MAJORITY, ORBIT, ORIGIN, SCALE } from "./content";
import { pickDaily, utcToday } from "./engine/scoring";
import type { Challenge, ModeId } from "./engine/types";
import { DAILY_ROUNDS } from "./engine/types";
import { apiEnabled, createRoom, createSession, fetchLeaderboard, fetchProfile, finishSession, joinRoom, payloadToChallenge, submitAnswer } from "./api";
import type { ApiProfile, LeaderboardEntry } from "./api";
import { MODES, Mark } from "./components/ui";
import { MajorityGame, OriginGame, ScaleGame } from "./games/SimpleModes";
import Home from "./Home";
import Results from "./Results";
import Room from "./games/Room";
import Admin from "./games/Admin";
import Account from "./games/Account";
const Orbit = lazy(() => import("./games/Orbit"));

type Rows = { label: string; score: number }[];
type Screen =
  | { name: "home" }
  | { name: "play"; mode: ModeId; daily: boolean; sessionId?: string; remote?: Challenge[]; nonce: number }
  | { name: "room"; code: string; mode: ModeId; isHost?: boolean }
  | { name: "admin" } | { name: "account" }
  | { name: "result"; mode: ModeId; daily: boolean; total: number; rounds: Rows };
interface Profile { xp: number; streak: number; lastDay: string; dailyDone: Record<string, number>; best: Record<string, number> }
const KEY = "meridian-profile-v1";
const EMPTY: Profile = { xp: 0, streak: 0, lastDay: "", dailyDone: {}, best: {} };
const load = (): Profile => { try { return { ...EMPTY, ...(JSON.parse(localStorage.getItem(KEY) ?? "") as Partial<Profile>) }; } catch { return EMPTY; } };
const shuffle = <T,>(xs: T[], n: number) => [...xs].sort(() => Math.random() - 0.5).slice(0, n);

export default function App() {
  const [screen, setScreen] = useState<Screen>({ name: "home" });
  const [profile, setProfile] = useState<Profile>(load);
  const [dark, setDark] = useState(() => localStorage.getItem("meridian-theme") === "dark" || (!localStorage.getItem("meridian-theme") && matchMedia("(prefers-color-scheme: dark)").matches));
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("meridian-theme", dark ? "dark" : "light");
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#0a1626" : "#edf1f2");
  }, [dark]);
  const today = utcToday();
  const save = (p: Profile) => { setProfile(p); localStorage.setItem(KEY, JSON.stringify(p)); };
  const [roomMode, setRoomMode] = useState<ModeId>("scale");
  const [joinCode, setJoinCode] = useState("");
  const [roomBusy, setRoomBusy] = useState(false);
  const [roomError, setRoomError] = useState("");
  const [apiProfile, setApiProfile] = useState<ApiProfile | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[] | null>(null);
  const [starting, setStarting] = useState<string | null>(null);

  /** Screen changes ride a view transition where the browser has one: the new screen sweeps in west to east. */
  const go = (s: Screen) => {
    const apply = () => { flushSync(() => setScreen(s)); window.scrollTo(0, 0); };
    if (document.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches) document.startViewTransition(apply);
    else apply();
  };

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
        go({ name: "play", mode, daily, sessionId: s.session_id, remote: s.challenges.map((ch) => payloadToChallenge(mode, ch.payload)), nonce: Date.now() });
        return;
      } catch { setStarting(null); /* shortcut: API down or daily already played -> local fallback below */ }
    }
    go({ name: "play", mode, daily, nonce: Date.now() });
  };

  const startRoom = async (join: boolean) => {
    setRoomBusy(true); setRoomError("");
    try {
      if (join) {
        const r = await joinRoom(joinCode.trim().toUpperCase());
        go({ name: "room", code: r.code, mode: roomMode });
      } else {
        const r = await createRoom(roomMode);
        go({ name: "room", code: r.code, mode: roomMode, isHost: true });
      }
    } catch { setRoomError(join ? "No room with that code. Check it with your host; rooms close when the host leaves." : "Could not create a room. Check that the game server is running."); }
    setRoomBusy(false);
  };

  const finish = async (mode: ModeId, daily: boolean, localTotal: number, rounds: Rows, sessionId?: string) => {
    let total = localTotal;
    if (sessionId) { try { total = (await finishSession(sessionId)).total; refreshApi(); } catch { /* keep local total */ } }
    const p = { ...profile, xp: profile.xp + Math.round(total / 10), dailyDone: { ...profile.dailyDone }, best: { ...profile.best } };
    if ((p.best[mode] ?? 0) < total) p.best[mode] = total;
    if (daily) {
      p.dailyDone[`${mode}:${today}`] = total;
      if (p.lastDay !== today) { p.streak = p.lastDay === new Date(Date.now() - 864e5).toISOString().slice(0, 10) ? p.streak + 1 : 1; p.lastDay = today; }
    }
    save(p); go({ name: "result", mode, daily, total, rounds });
  };

  const dailySets = useMemo(() => ({
    orbit: pickDaily(ORBIT, today, "orbit", DAILY_ROUNDS.orbit),
    origin: pickDaily(ORIGIN, today, "origin", DAILY_ROUNDS.origin),
    scale: pickDaily(SCALE, today, "scale", DAILY_ROUNDS.scale),
    majority: pickDaily(MAJORITY, today, "majority", DAILY_ROUNDS.majority),
  }), [today]);
  const nonce = screen.name === "play" ? screen.nonce : 0;
  const practiceSets = useMemo(() => ({ orbit: shuffle(ORBIT, 5), origin: shuffle(ORIGIN, 5), scale: shuffle(SCALE, 5), majority: shuffle(MAJORITY, 7) }), [nonce]); // eslint-disable-line react-hooks/exhaustive-deps

  const home = () => go({ name: "home" });
  const gameEl = (s: Extract<Screen, { name: "play" }>) => {
    const { mode, daily, sessionId, remote } = s;
    const done = (t: number, r: Rows) => void finish(mode, daily, t, r, sessionId);
    const scorer = sessionId ? async (a: Parameters<typeof submitAnswer>[1]) => submitAnswer(sessionId, a) : undefined;
    const pick = <T,>(local: T[]): T[] => (remote as T[] | undefined) ?? local;
    const common = { daily, onFinish: done, scorer, onExit: home };
    if (mode === "orbit") return <Suspense fallback={<p className="wrap py-16 text-[var(--muted)]">Loading maps</p>}><Orbit key={s.nonce} challenges={pick(daily ? dailySets.orbit : practiceSets.orbit)} {...common} /></Suspense>;
    if (mode === "scale") return <ScaleGame key={s.nonce} items={pick(daily ? dailySets.scale : practiceSets.scale)} {...common} />;
    if (mode === "origin") return <OriginGame key={s.nonce} items={pick(daily ? dailySets.origin : practiceSets.origin)} {...common} />;
    return <MajorityGame key={s.nonce} items={pick(daily ? dailySets.majority : practiceSets.majority)} {...common} />;
  };

  const jump = (id: string) => {
    const scroll = () => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
    if (screen.name !== "home") { go({ name: "home" }); setTimeout(scroll, 80); } else scroll();
  };

  const doneToday = Object.fromEntries(MODES.filter((m) => `${m}:${today}` in profile.dailyDone).map((m) => [m, profile.dailyDone[`${m}:${today}`]])) as Partial<Record<ModeId, number>>;
  const signedIn = Boolean(apiProfile?.email && !apiProfile.email.startsWith("guest:"));
  const focusMode = screen.name === "play" || screen.name === "room";

  return (
    <div className="min-h-screen">
      {!focusMode && (
        <header className="sticky top-0 z-40 border-b border-[var(--line)] bg-[color-mix(in_srgb,var(--bg)_86%,transparent)] backdrop-blur-md">
          <div className="wrap flex h-16 items-center gap-2">
            <button onClick={home} className="mr-auto flex items-center gap-2.5" data-testid="brand" aria-label="Meridian home">
              <Mark />
              <span className="headline text-[21px] tracking-[0.01em]">Meridian</span>
            </button>
            <nav className="flex items-center gap-1 text-[15px]" aria-label="Main">
              {([["Games", "games"], ["Rooms", "rooms"], ["Leaders", "leaders"]] as const).map(([n, id]) => (
                <button key={id} className="hidden rounded-full px-3.5 py-2 text-[var(--ink-2)] hover:bg-[var(--bg-2)] hover:text-[var(--ink)] md:block" onClick={() => jump(id)}>{n}</button>))}
              <button className="rounded-full px-3.5 py-2 text-[var(--ink-2)] hover:bg-[var(--bg-2)] hover:text-[var(--ink)]" onClick={() => (apiEnabled ? go({ name: "account" }) : jump("leaders"))} data-testid="nav-account">
                {signedIn ? apiProfile?.name || "Account" : "Profile"}</button>
              <button className="grid size-10 place-items-center rounded-full text-[var(--ink-2)] hover:bg-[var(--bg-2)]" onClick={() => setDark(!dark)} aria-label={dark ? "Switch to day theme" : "Switch to night theme"} data-testid="theme-toggle">
                {dark
                  ? <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden><circle cx="12" cy="12" r="4.5" /><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" /></svg>
                  : <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" /></svg>}
              </button>
            </nav>
          </div>
        </header>
      )}

      {screen.name === "home" && (
        <Home dark={dark} doneToday={doneToday} streak={apiProfile?.streak ?? profile.streak} xp={apiProfile?.xp ?? profile.xp} longest={apiProfile?.longest_streak}
          best={{ ...profile.best, ...(apiProfile?.best ?? {}) }} signedIn={signedIn} serverProfile={Boolean(apiProfile)} starting={starting}
          onPlay={(m, d) => void startPlay(m, d)} apiEnabled={apiEnabled} leaderboard={leaderboard} onAccount={() => go({ name: "account" })}
          room={{ mode: roomMode, setMode: setRoomMode, code: joinCode, setCode: setJoinCode, busy: roomBusy, error: roomError, start: (j) => void startRoom(j) }} />
      )}
      {screen.name === "play" && gameEl(screen)}
      {screen.name === "room" && <Room code={screen.code} game={screen.mode} isHost={screen.isHost} onExit={home} />}
      {screen.name === "admin" && <Admin />}
      {screen.name === "account" && <Account profile={apiProfile} onAuthChange={refreshApi} />}
      {screen.name === "result" && (
        <Results mode={screen.mode} daily={screen.daily} total={screen.total} rounds={screen.rounds} date={today} doneToday={doneToday}
          starting={starting} onPlay={(m, d) => void startPlay(m, d)} onHome={home} />
      )}

      {!focusMode && (
        <footer className="border-t border-[var(--line)]">
          <div className="wrap flex flex-col gap-3 py-8 text-sm text-[var(--muted)] sm:flex-row sm:items-center sm:justify-between">
            <p>New daily set at 00:00 UTC. Imagery: Esri World Imagery, NASA GIBS VIIRS City Lights, Esri Canvas (Esri, HERE, Garmin, © OpenStreetMap contributors). Land outline: Natural Earth.</p>
            {apiEnabled && <button className="link shrink-0 self-start text-[var(--muted)] sm:self-auto" onClick={() => go({ name: "admin" })} data-testid="nav-admin">Content admin</button>}
          </div>
        </footer>
      )}
    </div>
  );
}
