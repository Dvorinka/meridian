# Meridian - Multi-Mode Daily Guessing Games

One platform, four short daily games: **Orbit** (guess the location from satellite / night-lights / street imagery), **Origin** (guess where it comes from), **Scale** (guess the number), **Majority** (think like everyone else; Majority + Rarity variants).

## Run
```
pnpm install
pnpm dev      # http://localhost:5173
pnpm test     # scoring + daily determinism tests
pnpm build
```

## Status - foundation slice (first assignment)
- Shared engine in `src/engine/` (types, versioned scoring, deterministic daily seeding) - all four modes playable end-to-end.
- ORBIT is the flagship validation of the architecture: MapLibre maps, three imagery views (satellite Esri, NASA GIBS VIIRS night lights, OSM streets), pin guessing, hint cap, distance reveal.
- Guest profile (XP, streak, today's scores) persists in localStorage - explicitly guest-local until the Go/PostgreSQL backend (Phase 1) ships accounts.
- Design docs: `docs/ARCHITECTURE.md`, `docs/SCORING.md`, `docs/schema.sql`, roadmap phases 1-6 from the spec.

## Backend (Go API)
```
docker compose up -d --build   # Postgres :5434, Dragonfly :6380, API :8081
curl localhost:8081/api/health
```
Gin + pgx server in `server/`: migrations + seed on boot, server-authoritative scored sessions, published daily sets (identical picker to the TS prototype), guest-token and email/password auth, profile/leaderboard endpoints, admin challenge CRUD + daily publish (`X-Admin-Token`, dev token `dev-admin-token`), multiplayer rooms over WebSocket. Frontend still runs standalone (local scoring) until the API-integration slice lands - see `docs/HANDOFF.md` for state and remaining work.

## Not yet built (roadmap, not mocked)
Frontend<->API integration, multiplayer/admin/accounts UIs, larger content sets. Cards on the homepage say so rather than presenting dead buttons. Continuation state lives in `docs/HANDOFF.md`.

Imagery attribution: Esri World Imagery, NASA GIBS VIIRS City Lights 2012, © OpenStreetMap contributors. Re-evaluate licensing before production launch.
