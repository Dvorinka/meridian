set dotenv-load := false

# Meridian task runner. Defaults: API on :8081, Postgres on :5434.

dev:
    pnpm dev

test: test-fe test-go

test-fe:
    pnpm test

test-go:
    cd server && go test ./...

build:
    pnpm build

[private]
lint-go:
    cd server && go vet ./...

compose-up:
    docker compose up -d --build

compose-down:
    docker compose down

smoke:
    python3 scripts/smoke.py

export-content:
    pnpm exec tsx scripts/export-content.mjs
