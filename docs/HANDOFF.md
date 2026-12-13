# Handoff state (updated 2026-12-13, slices 1-3 done on branch meridian-loop-1)

## Done and verified
- Frontend foundation (React 19/Vite/TS/Tailwind v4): all 4 modes playable locally, guest profile in localStorage, ORBIT views satellite/night/street. Tests 7/7, build clean.
- Go backend (`server/`, Gin + pgx + coder/websocket): goose-style migrations (0001-0003), seed from `server/seed/content.json` (generated from `src/content.ts` by `scripts/export-content.mjs` via tsx - regenerate, never hand-edit), server-authoritative scoring identical to TS (cross-tested pickDaily vector), published daily sets auto-published at boot, guest-token + email/password cookie auth, sessions/answers/finish, profile XP/streak/best, leaderboards, admin challenge CRUD + daily publish behind ADMIN_TOKEN, multiplayer rooms (REST create/join + WS lobby/start/submit/reveal/next/final).
- Docker: `docker compose up -d --build` starts Postgres (host port 5434), Dragonfly (6380, currently unused), API on **8081** (8080 taken on tdub). Smoke-tested end-to-end: daily session, answer-leak check, finish, profile, leaderboard, duplicate-daily 409, WS room reveal.

- Slice 1 DONE (frontend <-> API): `src/api.ts` client gated on `VITE_API_URL` (see `.env.example`; copy to `.env.local`). Guest token in localStorage `meridian-guest-token`, sent as `X-Guest-Token` with credentials. Play creates a server session (daily|practice), games submit answers and render server reveal/score, finish uses server total; any API failure (or no VITE_API_URL) falls back to local scoring. Homepage shows API profile (XP/streak/best) and today's top-5 leaderboard when API is enabled. Verified: `pnpm test` 11/11, `pnpm build`, `go test ./...`, full API flow for all 4 modes, headless-Chrome click-through of remote Scale practice (server reveal rendered). Two fixes landed with it: CORS reflects origin + credentials (browsers reject `*` for credentialed fetches - broke profile load), and orbit public payload now includes `coords` as the clue-map centre (name/blurb still secret until reveal; ponytail shortcut - upgrade to server-rendered clue images).

- Slice 2 DONE (multiplayer UI): homepage "Play with friends" card (mode picker, create room -> 6-letter code, join by code) when `VITE_API_URL` set; `src/games/Room.tsx` WS screen (lobby roster, host start/next, per-mode single-round widgets incl. `OrbitSingle`, waiting counts, reveal with per-player scores + distribution bars, final standings). Server tweaks in `server/rooms.go`: welcome unicast (user_id/name/is_host), lobby players as {id,name}, reveal results carry user_id, room rounds use publicChallenge (orbit clue coords present). Verified: 2-player WS smoke (create/join/start/submit/reveal/next/final), headless-Chrome solo room through all 5 rounds to final standings. Note: standings keyed by user_id server-side; UI maps ids via roster/results.

- Slice 3 DONE (admin UI): header "Admin" (API mode only) -> `src/games/Admin.tsx`: token gate (sessionStorage `meridian-admin-token`, X-Admin-Token), challenge list grouped by mode with status, JSON payload/answer-key editors, status patch, create-challenge form, publish-daily by date. Server: admin list now returns challenge `status`. Verified: 401 on wrong token, list/editor/publish in headless Chrome, create+archive round-trip via API.

## Remaining (next slices, in order)
1. Accounts UI: register/login forms, guest merge.
3. Content depth: more challenges per mode (need >=20 orbit for variety), ORIGIN map-based country picking (currently select), majority real distributions accumulation job.
4. Polish: OpenAPI spec from routes, rate limiting, imagery licensing review, SEO/analytics, prod deploy (Ployz/Dokploy + Cloudflare).

## Rules for continuation threads
- Commit each verified slice with trailer `Authored By: TDvorak <info@tdvorak.dev>`. Run `pnpm test && pnpm build`, `go test ./...` (in server/), and API smoke before committing.
- Regenerate seed JSON via `pnpm exec tsx scripts/export-content.mjs` after editing `src/content.ts`.
- When your context nears its limit: update this file, commit, then create a NEW top-level T3 thread (worktree from your latest local commit, startFromOrigin:false) with a prompt pointing at this file and the remaining list, tell the user its link, and stop. The successor does the same - the loop continues until the remaining list is empty.
