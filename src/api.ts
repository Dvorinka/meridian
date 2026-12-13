import type { Answer, Challenge, ModeId } from "./engine/types";

export const API_URL = (import.meta.env.VITE_API_URL ?? "").replace(/\/+$/, "");
export const apiEnabled = API_URL.length > 0;

const GUEST_KEY = "meridian-guest-token";
export function guestToken(): string {
  let t = localStorage.getItem(GUEST_KEY);
  if (!t) {
    const b = new Uint8Array(24);
    crypto.getRandomValues(b);
    t = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
    localStorage.setItem(GUEST_KEY, t);
  }
  return t;
}

/** Map the frontend Answer union onto the Go server's Answer shape (server/score.go). */
export function toServerAnswer(a: Answer): Record<string, unknown> {
  switch (a.kind) {
    case "pin": return { kind: "pin", at: a.at, hint: a.hintUsed };
    case "country": return { kind: "country", code: a.code };
    case "number": return { kind: "number", value: a.value };
    case "text": return { kind: "text", text: a.value };
  }
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    credentials: "include",
    headers: { "Content-Type": "application/json", "X-Guest-Token": guestToken(), ...(init?.headers ?? {}) },
  });
  if (!res.ok) throw new Error(`${path} -> ${res.status}`);
  return res.json() as Promise<T>;
}

export interface ServerChallenge { id: string; game: ModeId; payload: Record<string, unknown> }
export interface SessionStart { session_id: string; game: ModeId; mode: string; date: string; challenges: ServerChallenge[] }
export interface ScoredAnswer { round: number; score: number; reveal: Record<string, unknown> }
export interface ApiProfile { xp: number; streak: number; longest_streak: number; last_daily_date: string | null; best: Record<string, number>; email?: string; name?: string }
export interface LeaderboardEntry { rank: number; name: string; score: number }

export const createSession = (game: ModeId, mode: "daily" | "practice", date?: string) =>
  apiFetch<SessionStart>("/api/sessions", { method: "POST", body: JSON.stringify({ game, mode, date }) });
export const submitAnswer = (sessionId: string, a: Answer) =>
  apiFetch<ScoredAnswer>(`/api/sessions/${sessionId}/answers`, { method: "POST", body: JSON.stringify(toServerAnswer(a)) });
export const finishSession = (sessionId: string) =>
  apiFetch<{ total: number; game: ModeId; mode: string }>(`/api/sessions/${sessionId}/finish`, { method: "POST" });
export const fetchProfile = () => apiFetch<ApiProfile>("/api/profile");
export const registerAccount = (email: string, password: string, name: string) =>
  apiFetch<{ user_id: string }>("/api/auth/register", { method: "POST", body: JSON.stringify({ email, password, name }) });
export const loginAccount = (email: string, password: string) =>
  apiFetch<{ user_id: string }>("/api/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
export const logoutAccount = () => apiFetch<{ ok: boolean }>("/api/auth/logout", { method: "POST", body: "{}" });
/** Fold the local guest token's server history into the cookie account (no-op when not logged in). */
export const mergeGuest = () => apiFetch<{ ok: boolean; merged: boolean }>("/api/auth/merge", { method: "POST", body: "{}" });
export const fetchLeaderboard = (mode?: ModeId) =>
  apiFetch<LeaderboardEntry[]>(`/api/leaderboard?scope=daily${mode ? `&mode=${mode}` : ""}`);
export const createRoom = (game: ModeId, rounds?: number) =>
  apiFetch<{ code: string; game: ModeId }>("/api/rooms", { method: "POST", body: JSON.stringify({ game, rounds }) });
export const joinRoom = (code: string) =>
  apiFetch<{ code: string; players: number }>(`/api/rooms/${code.toUpperCase()}/join`, { method: "POST", body: "{}" });
export interface AdminChallenge { id: string; game: ModeId; status?: string; payload: Record<string, unknown>; answer_key?: Record<string, unknown> }
async function adminFetch<T>(token: string, path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, { ...init, credentials: "include", headers: { "Content-Type": "application/json", "X-Admin-Token": token, ...(init?.headers ?? {}) } });
  if (!res.ok) throw new Error(`${path} -> ${res.status}`);
  return res.json() as Promise<T>;
}
export const adminListChallenges = (t: string) => adminFetch<AdminChallenge[]>(t, "/api/admin/challenges");
export const adminCreateChallenge = (t: string, ch: AdminChallenge) => adminFetch<AdminChallenge>(t, "/api/admin/challenges", { method: "POST", body: JSON.stringify(ch) });
export const adminPatchChallenge = (t: string, id: string, patch: { status?: string; payload?: unknown; answer_key?: unknown }) =>
  adminFetch<{ ok: boolean }>(t, `/api/admin/challenges/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(patch) });
export const adminPublishDaily = (t: string, date: string) => adminFetch<{ date: string; published: boolean }>(t, "/api/admin/daily/publish", { method: "POST", body: JSON.stringify({ date }) });

/** coder/websocket room endpoint authenticates via ?token=<guest token>. */
export const roomWsUrl = (code: string) =>
  `${API_URL.replace(/^http/, "ws")}/ws/rooms/${code.toUpperCase()}?token=${encodeURIComponent(guestToken())}`;

/** Public payloads carry no answer fields; default them so local scoring code paths stay type-safe pre-reveal. */
export function payloadToChallenge(game: ModeId, payload: Record<string, unknown>): Challenge {
  // SAFETY: server payloads match the challenge shapes minus answer fields defaulted here.
  switch (game) {
    case "orbit": return { name: "", blurb: "", ...(payload as object) } as unknown as Challenge;
    case "scale": return { answer: 0, ...(payload as object) } as unknown as Challenge;
    case "origin": return { exact: [], regions: [], continents: [], explanation: "", region: "", continent: "", ...(payload as object) } as unknown as Challenge;
    case "majority": return { answers: [], ...(payload as object) } as unknown as Challenge;
  }
}
