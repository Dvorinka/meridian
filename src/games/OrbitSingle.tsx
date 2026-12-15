import { useMemo, useState } from "react";
import MapView, { VIEW_LABEL, VIEW_ZOOM } from "../components/MapView";
import type { MapPin } from "../components/MapView";
import type { Answer, LatLng, ViewKind } from "../engine/types";

/** One Orbit round inside a multiplayer room: the clue on the left, the world to pin on the right. */
export default function OrbitSingle({ challenge, done, waiting, onSubmit }: { challenge: Record<string, unknown>; done: boolean; waiting: string; onSubmit: (a: Answer) => void }) {
  const coords = challenge.coords as LatLng;
  const view = (challenge.view as ViewKind) ?? "satellite";
  const [guess, setGuess] = useState<LatLng | null>(null);
  const [hint, setHint] = useState(false);
  const pins = useMemo<MapPin[]>(() => (guess ? [{ at: guess, kind: "guess", id: "guess" }] : []), [guess]);
  return (
    <section data-testid="room-orbit">
      <div className="grid overflow-hidden rounded-[22px] border border-[var(--line)] lg:grid-cols-[minmax(0,1.4fr)_2px_minmax(0,1fr)]">
        <div className="map-frame h-[46svh] min-h-[280px] lg:h-[560px]">
          <MapView key={`c-${String(challenge.id)}`} view={view} center={coords} zoom={VIEW_ZOOM[view]} minZoom={VIEW_ZOOM[view] - 2.5} testId="room-orbit-target" />
          <p className="panel absolute left-3 top-3 px-3 py-1.5 text-sm">{VIEW_LABEL[view]}</p>
          <div className="absolute bottom-3 left-3 right-14">
            {hint ? <p className="panel inline-block px-4 py-2.5 text-sm">Continent: <strong>{String(challenge.continent)}</strong>. This round now tops out at 800.</p>
              : !done && <button className="btn btn-sm border border-[var(--line)] bg-[var(--surface)]" onClick={() => setHint(true)}>Show the continent (max 800)</button>}
          </div>
        </div>
        <div className="meridian hidden lg:block" aria-hidden />
        <div className="h-[2px] bg-[var(--signal)] lg:hidden" aria-hidden />
        <div className="map-frame h-[42svh] min-h-[260px] lg:h-[560px]">
          <MapView key={`g-${String(challenge.id)}`} view="guess" center={{ lat: 22, lng: 10 }} zoom={0.9} pins={pins} interactivePin={!done} onPin={setGuess} testId="room-orbit-guess" />
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[var(--muted)]" role="status">{done ? `Answer sent${waiting ? `. ${waiting}.` : ". Waiting for the others."}` : guess ? "Pinned. Click again to move it." : "Click the world map where you think this is."}</p>
        {!done && <button className="btn btn-mode btn-lg" disabled={!guess} onClick={() => guess && onSubmit({ kind: "pin", at: guess, hintUsed: hint })} data-testid="room-orbit-submit">Lock in guess</button>}
      </div>
    </section>
  );
}
