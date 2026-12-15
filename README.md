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
- Complete platform: shared engine (`src/engine/`, versioned scoring, deterministic daily seeding), all four modes playable locally or server-scored, multiplayer rooms, accounts, admin UI. ORBIT uses MapLibre with satellite (Esri World Imagery), night-lights (NASA GIBS VIIRS) and street (Esri Canvas, unlabelled) clue views, a clue zoom-out limit, hint cap and an animated great-circle reveal. Origin supports map-click or selector country picking.
- Content v2: 22 Orbit locations, 14 Origin, 14 Scale (sourced + dated), 12 Majority rounds; 41 countries with centroids.
- Design docs: `docs/ARCHITECTURE.md`, `docs/SCORING.md`, `docs/openapi.yaml`, `docs/schema.sql`, `docs/HANDOFF.md`.

## Backend (Go API)
```
docker compose up -d --build   # Postgres :5434, Dragonfly :6380, API :8081
curl localhost:8081/api/health
```
Gin + pgx server in `server/`: migrations + seed on boot, server-authoritative scored sessions, published daily sets (identical picker to the TS prototype), guest-token and email/password auth, profile/leaderboard endpoints, admin challenge CRUD + daily publish (`X-Admin-Token`, dev token `dev-admin-token`), multiplayer rooms over WebSocket. Frontend <-> API integration has landed: copy `.env.example` to `.env.local` (`VITE_API_URL=http://localhost:8081`) for server-scored play with guest token in localStorage; without it the frontend plays standalone with local scoring. See `docs/HANDOFF.md` for state and remaining work.

## Production (live)
- Web: https://meridian-web-infos-team.tdvorak.dev
- API: https://meridian-infos-team.tdvorak.dev
- Hosted on Runway (rw.tdvorak.dev): `meridian-web` (Vite preset, VITE_API_URL baked to the API origin) and `meridian` (Go preset from `server/`, managed Postgres storage linked). Redeploy: `runway deploy` from repo root (web) or `server/` (API). Local compose (`docker compose up`) still works for development on :5174/:8081.
- Multiplayer rooms are single-instance in-memory; see `docs/HANDOFF.md`.

Imagery attribution: Esri World Imagery, Esri Canvas (Esri, HERE, Garmin, © OpenStreetMap contributors), NASA GIBS VIIRS City Lights 2012, land outline from Natural Earth. CARTO basemaps were dropped: they now require an API key. Re-evaluate licensing before production launch.

## Design
Night-side Earth identity: navy night theme and a pale day theme, each game coloured by something visible from orbit (Orbit sodium city light, Origin chlorophyll, Scale glacier, Majority aurora). Type is Anybody (display, its width axis tracks scores) and Geologica (UI), self-hosted via fontsource. The home globe (`src/components/Globe.tsx`) draws the real day/night terminator, and the midnight meridian doubles as the daily reset countdown. Tokens live in `src/index.css`; shared UI in `src/components/ui.tsx`. `scripts/bake-land.mjs` regenerates `src/lib/land.ts` from Natural Earth.
