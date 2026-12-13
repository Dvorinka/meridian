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

## Not yet built (roadmap, not mocked)
Go backend + PostgreSQL, accounts, server-published daily sets, multiplayer rooms/WebSockets, leaderboards, admin dashboard. Cards for these say so on the homepage rather than presenting dead buttons.

Imagery attribution: Esri World Imagery, NASA GIBS VIIRS City Lights 2012, © OpenStreetMap contributors. Re-evaluate licensing before production launch.
