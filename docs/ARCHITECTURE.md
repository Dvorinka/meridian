# Meridian - Architecture

Status: foundation slice built (this repo). Backend phases 1-5 below are the target design, not yet implemented. Nothing in the UI is mocked: all four modes play against the shared engine in `src/engine/`.

## Principles (from spec)
1. One platform, one session lifecycle, game-specific payloads.
2. Server-authoritative answers/scoring in production. The TS engine here is the reference implementation the Go scorer must match (same formulas, same `SCORING_VERSION`).
3. Daily sets are generated once, validated, then published - never re-rolled per visitor.
4. Guests play immediately; accounts only sync progress.

## Stack (locked profile)
React 19 + Vite + TS strict + Tailwind v4 | Go + Gin | PostgreSQL (goose migrations, sqlc/pgx) | DragonflyDB (Redis-compatible) | Better Auth cookie sessions | MapLibre GL JS | Docker Compose + Traefik + Cloudflare | R2 for uploaded media.

Imagery licensing for production must be re-evaluated before launch (Esri World Imagery / NASA GIBS / OSM are used in this prototype with attribution). Night-lights view: NASA GIBS VIIRS City Lights (GoogleMapsCompatible_Level8, maxzoom 8).

## Modules (Go, one binary, embedded web dist)
`auth` `profiles` `content` (admin CRUD, validation) `daily` (schedule/publish) `sessions` (create/submit/finish, idempotent) `scoring` (per-mode formulas) `leaderboard` `rooms` (WebSocket multiplayer) `stats` `achievements` `admin`.

## Shared engine contract (mirrors `src/engine/types.ts`)
- `Challenge` is a discriminated union per mode; `Answer` likewise. No mode assumes another mode's payload.
- `scoreChallenge(challenge, answer, scoringVersion) -> {score<=1000, label, detail}` - pure, unit-tested, versioned. Historical scores store the version used.
- Session lifecycle: `created -> in_progress -> finished`; one ranked daily attempt per (player, mode, UTC date) enforced by unique index; practice sessions never touch leaderboards.
- Answers are never sent to the client before submission (orbit coords, scale truth, majority distribution stay server-side; client receives only display fields).

## Daily lifecycle
1. Admin/curation pipeline validates each challenge (coords resolve, imagery loads, scale source+year present, majority aliases reviewed).
2. Scheduler pre-generates sets for upcoming N days in `daily_challenges` (mode, date_utc, ordered challenge ids, scoring_version, status draft/published).
3. At 00:00 UTC the published set becomes active. Prototype equivalent: `pickDaily(pool, utcDate, mode, count)` seeded hash - deterministic, but production replaces the seed with the published row so sets can be curated, not just shuffled.
4. Streak: completing >=1 daily mode on a UTC day extends it.

## ORBIT view variants
Each orbit challenge carries one primary `view`: `satellite | night | street`. Daily locks the view (fairness); practice lets the player switch views of the same location. Night-lights rounds start zoomed out (that is the identification skill). Future variants (topographic, labels-only) are new `view` values + a tile style in `MapView` - no engine change.

## Multiplayer (Phase 4)
Private rooms 2-8 players over WebSockets: host picks mode/rounds/difficulty, server deals identical challenges, collects submissions, reveals synchronously, computes live leaderboard. Async challenges reuse daily/practice sessions via shareable IDs. Server controls progression; disconnects keep submitted answers; duplicate submissions rejected by unique (round, player).

## API sketch (OpenAPI is source of truth when backend lands)
`GET /api/daily?date=` `POST /api/sessions` `POST /api/sessions/{id}/answers` `POST /api/sessions/{id}/finish` `GET /api/leaderboards/{scope}` `WS /ws/rooms/{code}` `GET /api/profile` admin: `CRUD /api/admin/challenges`, `POST /api/admin/daily/publish`.

## Acceptance criteria for this slice
- All four modes playable end-to-end (question -> answer -> reveal -> results) on desktop and mobile widths.
- Daily sets identical across reloads for the same UTC date (tested).
- Scoring monotonic/bounded, hint cap, scale zero/negative handling (tested).
- Guest profile persists XP/streak/best locally; clearly labelled as guest-local until accounts ship.
