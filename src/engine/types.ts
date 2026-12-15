/** Shared game-engine contract. Every mode implements this shape;
 *  the server (Go) mirrors these interfaces - see docs/ARCHITECTURE.md. */

export type ModeId = "orbit" | "origin" | "scale" | "majority";
export type ViewKind = "satellite" | "night" | "street";

export interface LatLng { lat: number; lng: number }

export interface OrbitChallenge {
  id: string; mode: "orbit"; name: string; coords: LatLng;
  continent: string; difficulty: 1 | 2 | 3; view: ViewKind; blurb: string;
}
export interface CountryRef { code: string; name: string; region: string; continent: string; lat?: number; lng?: number }
export interface OriginChallenge {
  id: string; mode: "origin"; subject: string; question: string; kind: string;
  /** relation kinds are distinct: domestication != invention != production != distribution */
  exact: string[]; region: string; regions: string[]; continent: string; continents: string[];
  explanation: string;
}
export interface ScaleChallenge {
  id: string; mode: "scale"; question: string; unit: string; category: string;
  answer: number; year: number; source: string;
}
export interface MajorityAnswer { canonical: string; aliases: string[]; share: number }
export interface MajorityChallenge {
  id: string; mode: "majority"; prompt: string; variant: "majority" | "rarity";
  answers: MajorityAnswer[];
}
export type Challenge = OrbitChallenge | OriginChallenge | ScaleChallenge | MajorityChallenge;

export type Answer =
  | { kind: "pin"; at: LatLng; hintUsed: boolean }
  | { kind: "country"; code: string }
  | { kind: "number"; value: number }
  | { kind: "text"; value: string };

export interface ScoreResult {
  score: number; max: number; label: string; detail: string;
}

export const MAX_PER_ROUND = 1000;
export const SCORING_VERSION = "v1";
export const DAILY_ROUNDS: Record<ModeId, number> = { orbit: 5, origin: 5, scale: 5, majority: 7 };
