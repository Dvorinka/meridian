import { useEffect, useState } from "react";
import Globe from "./components/Globe";
import { Face } from "./components/Faces";
import { CodeInput, MODES, MODE_NAME, Reading } from "./components/ui";
import type { LeaderboardEntry } from "./api";
import { DAILY_ROUNDS } from "./engine/types";
import type { ModeId } from "./engine/types";
import { fmtDuration, fmtLng, midnightLng, msToReset } from "./lib/sun";

export interface HomeProps {
  dark: boolean;
  doneToday: Partial<Record<ModeId, number>>;
  streak: number;
  xp: number;
  longest?: number;
  best: Record<string, number>;
  signedIn: boolean;
  serverProfile: boolean;
  starting: string | null;
  onPlay: (mode: ModeId, daily: boolean) => void;
  apiEnabled: boolean;
  leaderboard: LeaderboardEntry[] | null;
  room: { mode: ModeId; setMode: (m: ModeId) => void; code: string; setCode: (c: string) => void; busy: boolean; error: string; start: (join: boolean) => void };
  onAccount: () => void;
}

const CATEGORIES: { name: string; line: string; modes: ModeId[] }[] = [
  { name: "Discover", line: "Places, and where things come from.", modes: ["orbit", "origin"] },
  { name: "Estimate", line: "Numbers about the world.", modes: ["scale"] },
  { name: "Think", line: "What everyone else will say.", modes: ["majority"] },
];
const ABOUT: Record<ModeId, { blurb: string; meta: string }> = {
  orbit: { blurb: "Read a place from orbit, then pin it on the map. Satellite, night lights or bare street geometry.", meta: "5 rounds, scored by distance" },
  origin: { blurb: "Where does it really come from? Domestication, invention and modern production are different answers.", meta: "5 rounds, exact country, region or continent" },
  scale: { blurb: "Populations, distances, habits. Set your estimate on a logarithmic tape; percentage error decides.", meta: "5 rounds, every figure sourced and dated" },
  majority: { blurb: "Knowing is not enough. Predict what everyone else says, or find the rare answer nobody thought of.", meta: "7 rounds, Majority and Rarity" },
};

function useNow(ms: number) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}

function Readout() {
  const now = useNow(15_000);
  const lng = midnightLng(now);
  return (
    <div className="flex gap-4" aria-live="off">
      <span className="meridian shrink-0 self-stretch" aria-hidden />
      <p className="text-[var(--ink-2)]">
        Midnight is at <strong className="tnum font-semibold text-[var(--ink)]">{fmtLng(lng)}</strong>, moving west.<br />
        New set in <strong className="tnum font-semibold text-[var(--ink)]" data-testid="reset-countdown">{fmtDuration(msToReset(now))}</strong>, when it reaches Greenwich.
      </p>
    </div>
  );
}

function DayMeter({ doneToday }: { doneToday: HomeProps["doneToday"] }) {
  return (
    <div className="flex gap-1.5" role="img" aria-label={`Today: ${MODES.filter((m) => doneToday[m] !== undefined).length} of 4 games done`}>
      {MODES.map((m) => (
        <span key={m} data-mode={m} className="relative h-2 overflow-hidden rounded-full bg-[var(--line)]" style={{ flexGrow: DAILY_ROUNDS[m] }}>
          <span className="absolute inset-y-0 left-0 rounded-full bg-[var(--mode)] transition-[width] duration-700" style={{ width: `${((doneToday[m] ?? 0) / (DAILY_ROUNDS[m] * 1000)) * 100}%` }} />
        </span>
      ))}
    </div>
  );
}

export default function Home(p: HomeProps) {
  const total = MODES.reduce((s, m) => s + (p.doneToday[m] ?? 0), 0);
  const next = MODES.find((m) => p.doneToday[m] === undefined);
  const now = new Date();
  const globeLabel = `Globe showing where it is day and night right now. Midnight is at ${fmtLng(midnightLng(now))}.`;
  return (
    <main>
      {/* Hero: the world as it is lit right now, and how far midnight is from the next set */}
      <section className="relative overflow-hidden">
        <div className="wrap relative grid min-h-[min(860px,calc(100svh-64px))] items-center gap-2 pb-12 pt-2 lg:grid-cols-2 lg:pb-20 lg:pt-6">
          <div className="relative mx-auto aspect-square w-[min(86%,380px)] lg:absolute lg:right-[-8vw] xl:right-[-12vw] lg:top-1/2 lg:mx-0 lg:w-[min(56vw,820px)] lg:-translate-y-1/2">
            <Globe dark={p.dark} label={globeLabel} className="absolute inset-0 h-full w-full rounded-full" />
          </div>
          <div className="relative z-10 lg:py-10">
            <p className="text-[var(--muted)]">{now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}</p>
            <h1 className="display knockout mt-4 text-[clamp(46px,7.4vw,112px)] lg:text-[min(6.4vw,104px)]">Locate.<br />Trace.<br />Estimate.<br />Predict.</h1>
            <p className="mt-7 max-w-[44ch] text-lg text-[var(--ink-2)]">Four short games about the world. Everyone plays the same set today, two to five minutes a game, no account needed.</p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              {next
                ? <button className="btn btn-cta btn-lg" disabled={p.starting !== null} onClick={() => p.onPlay(next, true)} data-testid="hero-play">{p.starting === `${next}:daily` ? "Starting" : `Play today's ${MODE_NAME[next]}`}</button>
                : <button className="btn btn-cta btn-lg" disabled={p.starting !== null} onClick={() => p.onPlay("orbit", false)}>All four done. Practice Orbit</button>}
              <a className="btn btn-quiet btn-lg" href="#games">See all four</a>
            </div>
            <div className="mt-9"><Readout /></div>
            <div className="mt-7 max-w-md">
              <DayMeter doneToday={p.doneToday} />
              <p className="mt-3 flex justify-between text-sm text-[var(--muted)]">
                <span><strong className="tnum text-[var(--ink)]">{total.toLocaleString("en-US")}</strong> of 22,000 today</span>
                <span>Streak <strong className="tnum text-[var(--ink)]">{p.streak}</strong> {p.streak === 1 ? "day" : "days"}</span>
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Today's set */}
      <section id="games" className="wrap scroll-mt-20 pb-20 pt-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 className="headline text-[clamp(34px,5vw,60px)]">Today's set</h2>
          <p className="text-[var(--muted)]">Same challenges for every player until 00:00 UTC.</p>
        </div>
        {CATEGORIES.map((cat) => (
          <div key={cat.name} id={`cat-${cat.name.toLowerCase()}`} className="mt-12 scroll-mt-20">
            <div className="flex items-baseline gap-4 border-b border-[var(--line)] pb-3">
              <h3 className="headline text-2xl">{cat.name}</h3>
              <p className="text-[var(--muted)]">{cat.line}</p>
            </div>
            {cat.modes.map((m) => {
              const done = p.doneToday[m];
              return (
                <article key={m} id={`card-${m}`} data-mode={m} className="group grid scroll-mt-24 gap-5 border-b border-[var(--line)] py-7 md:grid-cols-[300px_minmax(0,1fr)_auto] md:items-center md:gap-10">
                  <div className="h-[132px] overflow-hidden rounded-[18px] bg-[var(--bg-2)] px-2 transition-colors group-hover:bg-[color-mix(in_srgb,var(--mode)_8%,var(--bg-2))] md:h-[150px]"><Face mode={m} /></div>
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-3">
                      <h4 className="display text-[40px] sm:text-[48px]">{MODE_NAME[m]}</h4>
                      <span className="size-2.5 rounded-full bg-[var(--mode)]" aria-hidden />
                    </div>
                    <p className="mt-2 max-w-[56ch] text-[var(--ink-2)]">{ABOUT[m].blurb}</p>
                    <p className="mt-2 text-sm text-[var(--muted)]">{ABOUT[m].meta}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 md:flex-col md:items-end">
                    {done !== undefined && (
                      <p className="mr-auto text-[var(--muted)] md:mr-0 md:text-right" data-testid={`done-${m}`}>
                        <Reading value={done} max={DAILY_ROUNDS[m] * 1000} animate={false} className="text-4xl text-[var(--ink)]" />
                        <span className="block text-sm">Done today, of {(DAILY_ROUNDS[m] * 1000).toLocaleString("en-US")}</span>
                      </p>
                    )}
                    <div className="flex gap-2">
                      {done === undefined && <button className="btn btn-mode" disabled={p.starting !== null} onClick={() => p.onPlay(m, true)} data-testid={`play-${m}-daily`}>{p.starting === `${m}:daily` ? "Starting" : "Play today's"}</button>}
                      <button className="btn btn-quiet" disabled={p.starting !== null} onClick={() => p.onPlay(m, false)} data-testid={`play-${m}-practice`}>{p.starting === `${m}:practice` ? "Starting" : "Practice"}</button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ))}
      </section>

      {/* Rooms */}
      <section id="rooms" className="scroll-mt-16 border-y border-[var(--line)] bg-[var(--bg-2)] py-20" data-testid="multiplayer">
        <div className="wrap">
          <h2 className="headline text-[clamp(34px,5vw,60px)]">Play together</h2>
          <p className="mt-3 max-w-[56ch] text-lg text-[var(--muted)]">Same rounds at the same moment, up to eight players. Nobody sees an answer until everyone has locked in.</p>
          {p.apiEnabled ? (
            <div className="mt-10 grid gap-5 md:grid-cols-2">
              <div className="panel flex flex-col p-6 sm:p-7" data-mode={p.room.mode}>
                <p className="headline text-xl">Host a room</p>
                <p className="mt-1 text-[var(--muted)]">Pick the game. You start it when everyone is in.</p>
                <div className="seg mt-5 w-fit flex-wrap" role="group" aria-label="Room game">
                  {MODES.map((m) => <button key={m} aria-pressed={p.room.mode === m} onClick={() => p.room.setMode(m)} data-testid={`room-mode-${m}`}>{MODE_NAME[m]}</button>)}
                </div>
                <button className="btn btn-mode btn-lg mt-7 w-fit" disabled={p.room.busy} onClick={() => p.room.start(false)} data-testid="room-create">{p.room.busy ? "Opening" : `Create ${MODE_NAME[p.room.mode]} room`}</button>
              </div>
              <form className="panel flex flex-col p-6 sm:p-7" onSubmit={(e) => { e.preventDefault(); p.room.start(true); }}>
                <p className="headline text-xl">Join with a code</p>
                <p className="mt-1 text-[var(--muted)]">Six letters and digits, from your host.</p>
                <div className="mt-5"><CodeInput value={p.room.code} onChange={p.room.setCode} /></div>
                <button className="btn btn-cta btn-lg mt-7 w-fit" disabled={p.room.busy || p.room.code.length < 6} data-testid="room-join">Join room</button>
              </form>
              {p.room.error && <p className="text-[var(--bad)] md:col-span-2" role="alert">{p.room.error}</p>}
            </div>
          ) : <p className="mt-8 max-w-[60ch] text-[var(--ink-2)]">Rooms need the game server. Set <code>VITE_API_URL</code> (see <code>.env.example</code>) and restart the dev server.</p>}
        </div>
      </section>

      {/* Standings */}
      <section id="leaders" className="wrap scroll-mt-16 grid gap-12 py-20 md:grid-cols-[1.3fr_1fr]">
        <div data-testid="leaderboard">
          <h2 className="headline text-[clamp(30px,4vw,48px)]">Today's leaders</h2>
          {p.leaderboard ? (
            p.leaderboard.length ? (
              <ol className="mt-6">
                {p.leaderboard.slice(0, 8).map((e) => (
                  <li key={e.rank} className="flex items-baseline gap-4 border-b border-[var(--line)] py-3">
                    <span className="tnum w-6 text-[var(--muted)]">{e.rank}</span>
                    <span className="min-w-0 flex-1 truncate">{e.name}</span>
                    <strong className="tnum">{e.score.toLocaleString("en-US")}</strong>
                  </li>
                ))}
              </ol>
            ) : <p className="mt-4 text-[var(--muted)]">Nobody has finished a daily game yet today. The first score goes here.</p>
          ) : <p className="mt-4 max-w-[52ch] text-[var(--muted)]">{p.apiEnabled ? "The leaderboard is unavailable right now. Local play still works and scores sync when the server is back." : "Leaderboards need the game server. Set VITE_API_URL to enable server-scored play."}</p>}
        </div>
        <div>
          <h2 className="headline text-[clamp(30px,4vw,48px)]">Your record</h2>
          <dl className="mt-6 grid grid-cols-3 gap-4">
            <div><dt className="text-sm text-[var(--muted)]">XP</dt><dd className="reading text-5xl">{p.xp.toLocaleString("en-US")}</dd></div>
            <div><dt className="text-sm text-[var(--muted)]">Streak</dt><dd className="reading text-5xl">{p.streak}</dd></div>
            <div><dt className="text-sm text-[var(--muted)]">Longest</dt><dd className="reading text-5xl">{p.longest ?? p.streak}</dd></div>
          </dl>
          <ul className="mt-6 space-y-2">
            {MODES.map((m) => (
              <li key={m} data-mode={m} className="flex items-center gap-3 text-[var(--ink-2)]">
                <span className="size-2.5 rounded-full bg-[var(--mode)]" aria-hidden />
                <span className="flex-1">Best {MODE_NAME[m]}</span>
                <span className="tnum">{p.best[m] ? p.best[m].toLocaleString("en-US") : "Not played"}</span>
              </li>
            ))}
          </ul>
          <p className="mt-6 text-sm text-[var(--muted)]">
            {p.signedIn ? "Synced to your account." : p.serverProfile ? "Saved as a guest on this device. " : "Saved in this browser. "}
            {!p.signedIn && p.apiEnabled && <button className="link" onClick={p.onAccount}>Create an account to keep it everywhere.</button>}
          </p>
        </div>
      </section>
    </main>
  );
}
