# Handoff state (updated 2026-12-13)

## Done and verified
- Frontend foundation (React 19/Vite/TS/Tailwind v4): all 4 modes playable locally, guest profile in localStorage, ORBIT views satellite/night/street. Tests 7/7, build clean.
- Go backend (`server/`, Gin + pgx + coder/websocket): goose-style migrations (0001-0003), seed from `server/seed/content.json` (generated from `src/content.ts` by `scripts/export-content.mjs` via tsx - regenerate, never hand-edit), server-authoritative scoring identical to TS (cross-tested pickDaily vector), published daily sets auto-published at boot, guest-token + email/password cookie auth, sessions/answers/finish, profile XP/streak/best, leaderboards, admin challenge CRUD + daily publish behind ADMIN_TOKEN, multiplayer rooms (REST create/join + WS lobby/start/submit/reveal/next/final).
- Docker: `docker compose up -d --build` starts Postgres (host port 5434), Dragonfly (6380, currently unused), API on **8081** (8080 taken on tdub). Smoke-tested end-to-end: daily session, answer-leak check, finish, profile, leaderboard, duplicate-daily 409, WS room reveal.

## Remaining (next slices, in order)
1. Frontend <-> API integration: `VITE_API_URL` client, server sessions for daily/practice (games currently score locally from full challenge objects - refactor to public payload + submit/reveal), guest token in localStorage, leaderboard preview on homepage, profile from API. Keep local mode working as fallback when no API URL set.
2. Multiplayer UI: create/join room by code, WS game screen reusing Orbit/SimpleModes components, live standings.
3. Admin UI: token-gated challenge list/edit/publish page (backend endpoints exist).
4. Accounts UI: register/login forms, guest merge.
5. Content depth: more challenges per mode (need >=20 orbit for variety), ORIGIN map-based country picking (currently select), majority real distributions accumulation job.
6. Polish: OpenAPI spec from routes, rate limiting, imagery licensing review, SEO/analytics, prod deploy (Ployz/Dokploy + Cloudflare).

## Rules for continuation threads
- Commit each verified slice with trailer `Authored By: TDvorak <info@tdvorak.dev>`. Run `pnpm test && pnpm build`, `go test ./...` (in server/), and API smoke before committing.
- Regenerate seed JSON via `pnpm exec tsx scripts/export-content.mjs` after editing `src/content.ts`.
- When your context nears its limit: update this file, commit, then create a NEW top-level T3 thread (worktree from your latest local commit, startFromOrigin:false) with a prompt pointing at this file and the remaining list, tell the user its link, and stop. The successor does the same - the loop continues until the remaining list is empty.
