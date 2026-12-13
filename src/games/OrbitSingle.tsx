import { useMemo, useState } from "react";
import MapView, { VIEW_LABEL, VIEW_ZOOM } from "../components/MapView";
import type { Answer, LatLng, ViewKind } from "../engine/types";

/** Single-round Orbit for multiplayer rooms: clue map from payload coords, world guess map. */
export default function OrbitSingle({ challenge, done, waiting, onSubmit }: { challenge: Record<string, unknown>; done: boolean; waiting: string; onSubmit: (a: Answer) => void }) {
  const coords = challenge.coords as LatLng;
  const view = (challenge.view as ViewKind) ?? "satellite";
  const [guess, setGuess] = useState<LatLng | null>(null);
  const [hint, setHint] = useState(false);
  const pins = useMemo(() => guess ? [{ at: guess, color: "#ff5c39", id: "guess" }] : [], [guess]);
  return (
    <section className="mt-6" data-testid="room-orbit">
      <span className="chip accent-orbit">ROOM ORBIT</span>
      <div className="mt-3 grid gap-4 lg:grid-cols-2">
        <div>
          <div className="overflow-hidden rounded-2xl border border-black/10 dark:border-white/10">
            <MapView key={`c-${String(challenge.id)}`} view={view} center={coords} zoom={VIEW_ZOOM[view]} testId="room-orbit-target" className="h-[340px] w-full" />
          </div>
          <p className="mt-2 text-sm text-[var(--muted)]">{VIEW_LABEL[view]} imagery - pan and zoom freely. This round uses {VIEW_LABEL[view]}.</p>
        </div>
        <div>
          <div className="overflow-hidden rounded-2xl border border-black/10 dark:border-white/10">
            <MapView key={`g-${String(challenge.id)}`} view="street" center={{ lat: 20, lng: 0 }} zoom={1} pins={pins} interactivePin={!done} onPin={setGuess} testId="room-orbit-guess" className="h-[340px] w-full" />
          </div>
          <p className="mt-2 text-sm text-[var(--muted)]">{done ? `Answer sent${waiting ? ` · ${waiting}` : ""}` : "Click anywhere on the world map to drop your pin."}</p>
          {hint && <p className="mt-3 rounded-xl bg-[var(--panel)] px-4 py-3 text-sm">Continent: <strong>{String(challenge.continent)}</strong>. Using a hint caps this round at 800 points.</p>}
        </div>
      </div>
      {!done && (
        <div className="mt-5 flex flex-wrap gap-3">
          {!hint && <button className="btn-ghost" onClick={() => setHint(true)}>Reveal continent hint</button>}
          <button className="btn-primary ml-auto" disabled={!guess} onClick={() => guess && onSubmit({ kind: "pin", at: guess, hintUsed: hint })} data-testid="room-orbit-submit">Submit guess</button>
        </div>
      )}
    </section>
  );
}
