import type { Answer, Challenge, ScoreResult } from "./types";
import { MAX_PER_ROUND } from "./types";

/** Configurable, versioned formulas (SCORING_VERSION v1). Mirrored server-side in Go. */
export const ORBIT_PARAMS = { scaleKm: 1500, exponent: 0.65, hintCap: 800 };
export const SCALE_PARAMS = { decay: 3 };

export function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371, d = (x: number) => (x * Math.PI) / 180;
  const h = Math.sin(d(b.lat - a.lat) / 2) ** 2 +
    Math.cos(d(a.lat)) * Math.cos(d(b.lat)) * Math.sin(d(b.lng - a.lng) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export const scoreOrbit = (km: number, hintUsed = false): number => {
  if (km <= 0.05) return MAX_PER_ROUND;
  const raw = Math.round(MAX_PER_ROUND * Math.exp(-((km / ORBIT_PARAMS.scaleKm) ** ORBIT_PARAMS.exponent)));
  return hintUsed ? Math.min(raw, ORBIT_PARAMS.hintCap) : raw;
};

export const scaleError = (guess: number, truth: number): number =>
  truth === 0 ? Math.abs(guess) : Math.abs(guess - truth) / Math.abs(truth);

export const scoreScale = (guess: number, truth: number): number =>
  guess < 0 || !Number.isFinite(guess) ? 0 :
    Math.round(MAX_PER_ROUND * Math.exp(-scaleError(guess, truth) * SCALE_PARAMS.decay));

export const normalizeAnswer = (s: string): string =>
  s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

export function scoreChallenge(c: Exclude<Challenge, { mode: "orbit" }>, a: Answer, countries: Map<string, { region: string; continent: string }>): ScoreResult {
  if (c.mode === "scale" && a.kind === "number") {
    const err = scaleError(a.value, c.answer);
    return { score: scoreScale(a.value, c.answer), max: MAX_PER_ROUND, label: "MARK", detail: `Answer ${c.answer.toLocaleString()} ${c.unit} (${c.year}, ${c.source}). Error ${(err * 100).toFixed(1)}%.` };
  }
  if (c.mode === "origin" && a.kind === "country") {
    const g = countries.get(a.code);
    if (c.exact.includes(a.code)) return { score: 1000, max: 1000, label: "EXACT", detail: c.explanation };
    if (g && c.regions.includes(g.region)) return { score: 600, max: 1000, label: "REGION", detail: c.explanation };
    if (g && c.continents.includes(g.continent)) return { score: 300, max: 1000, label: "CONTINENT", detail: c.explanation };
    return { score: 0, max: 1000, label: "MISS", detail: c.explanation };
  }
  if (c.mode === "majority" && a.kind === "text") {
    const n = normalizeAnswer(a.value);
    const hit = c.answers.find((x) => x.aliases.some((al) => normalizeAnswer(al) === n));
    if (!hit) return { score: 0, max: 1000, label: "NOT LISTED", detail: "That answer was outside the accepted set for this seeded round." };
    const top = Math.max(...c.answers.map((x) => x.share));
    const score = c.variant === "majority"
      ? Math.round(1000 * (hit.share / top))
      : Math.round(1000 * (1 - hit.share));
    return { score, max: 1000, label: c.variant === "majority" ? "SHARE " + Math.round(hit.share * 100) + "%" : "SHARE " + Math.round(hit.share * 100) + "%", detail: `${hit.canonical} was given by ${Math.round(hit.share * 100)}% of seeded respondents.` };
  }
  return { score: 0, max: 1000, label: "NO ANSWER", detail: "" };
}

/** Deterministic PRNG seeded from UTC date + mode: same daily set for every player. */
export function hashSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function mulberry32(seed: number): () => number {
  let a = seed;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function pickDaily<T>(pool: readonly T[], dateISO: string, mode: string, count: number): T[] {
  const rnd = mulberry32(hashSeed(`${dateISO}:${mode}`));
  const arr = [...pool];
  for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
  return arr.slice(0, count);
}
export const utcToday = (d = new Date()): string => d.toISOString().slice(0, 10);
