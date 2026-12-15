# Meridian - Multi-Mode Daily Guessing Games

One platform, four short daily games: **Orbit** (guess the location from satellite / night-lights / street imagery), **Origin** (guess where it comes from), **Scale** (guess the number), **Majority** (think like everyone else; Majority + Rarity variants).

## Run
```
pnpm install
cp .env.example .env.local   # enables server-scored play (optional)
pnpm dev      # http://localhost:5173 - open via localhost, not 127.0.0.1 (cookies)
just test     # frontend tests + Go tests
just smoke    # end-to-end API smoke (needs docker compose up)
pnpm build
```

## Status
- Complete platform: shared engine (`src/engine/`, versioned scoring, deterministic daily seeding), all four modes playable locally or server-scored, multiplayer rooms, accounts, admin UI. ORBIT uses MapLibre with satellite (Esri), night-lights (NASA GIBS VIIRS) and street (OSM) views, hint cap, distance reveal. Origin supports map-click or selector country picking.
- Content v2: 22 Orbit locations, 14 Origin, 14 Scale (sourced + dated), 12 Majority rounds; 41 countries with centroids.
- Design docs: `docs/ARCHITECTURE.md`, `docs/SCORING.md`, `docs/openapi.yaml`, `docs/schema.sql`, `docs/HANDOFF.md`.

## Backend (Go API)
```
docker compose up -d --build   # Postgres :5434, Dragonfly :6380, API :8081
curl localhost:8081/api/health
```
Gin + pgx server in `server/`: migrations + seed on boot, server-authoritative scored sessions, published daily sets (identical picker to the TS prototype), guest-token and email/password auth, profile/leaderboard endpoints, admin challenge CRUD + daily publish (`X-Admin-Token`, dev token `dev-admin-token`), multiplayer rooms over WebSocket. Frontend <-> API integration has landed: copy `.env.example` to `.env.local` (`VITE_API_URL=http://localhost:8081`) for server-scored play with guest token in localStorage; without it the frontend plays standalone with local scoring. See `docs/HANDOFF.md` for state and remaining work.

## Production shape
`docker compose up -d --build` also builds `web` (nginx serving the built frontend, proxying `/api` and `/ws` to the API) on :5174. Multiplayer rooms are single-instance in-memory; see `docs/HANDOFF.md`.

Imagery attribution: Esri World Imagery, NASA GIBS VIIRS City Lights 2012, © OpenStreetMap contributors. Re-evaluate licensing before production launch.
