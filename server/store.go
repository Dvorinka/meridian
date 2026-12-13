package main

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
)

func runMigrations(ctx context.Context) error {
	_, err := db.Exec(ctx, `create table if not exists schema_migrations(version text primary key, applied_at timestamptz default now())`)
	if err != nil {
		return err
	}
	files, _ := filepath.Glob("migrations/*.sql")
	sort.Strings(files)
	for _, f := range files {
		ver := filepath.Base(f)
		var done string
		db.QueryRow(ctx, `select version from schema_migrations where version=$1`, ver).Scan(&done)
		if done == ver {
			continue
		}
		b, err := os.ReadFile(f)
		if err != nil {
			return err
		}
		sql := string(b)
		if i := strings.Index(sql, "-- +goose Down"); i >= 0 {
			sql = sql[:i]
		}
		sql = strings.ReplaceAll(sql, "-- +goose Up", "")
		if _, err := db.Exec(ctx, sql); err != nil {
			return fmt.Errorf("%s: %w", ver, err)
		}
		db.Exec(ctx, `insert into schema_migrations(version) values($1) on conflict do nothing`, ver)
	}
	return nil
}

// setting ids column: practice order persisted as settings->'ids' on game_sessions (added in migration 0002).
func seed(ctx context.Context) error {
	var n int
	db.QueryRow(ctx, `select count(*) from challenges`).Scan(&n)
	b, err := os.ReadFile("seed/content.json")
	if err != nil {
		return err
	}
	var raw struct {
		ORBIT     []map[string]any `json:"orbit"`
		ORIGIN    []map[string]any `json:"origin"`
		SCALE     []map[string]any `json:"scale"`
		MAJORITY  []map[string]any `json:"majority"`
		Countries []CountryRef     `json:"countries"`
	}
	if err := json.Unmarshal(b, &raw); err != nil {
		return err
	}
	countries = map[string]CountryRef{}
	for _, c := range raw.Countries {
		countries[c.Code] = c
	}
	_ = n
	for i, o := range raw.ORBIT {
		payload := map[string]any{"id": o["id"], "mode": "orbit", "difficulty": o["difficulty"], "view": o["view"], "continent": o["continent"]}
		key := map[string]any{"coords": o["coords"], "name": o["name"], "continent": o["continent"], "blurb": o["blurb"]}
		insertChallenge(ctx, o["id"].(string), "orbit", i, payload, key)
	}
	for i, o := range raw.ORIGIN {
		payload := map[string]any{"id": o["id"], "mode": "origin", "subject": o["subject"], "question": o["question"], "kind": o["kind"]}
		names := []string{}
		for _, code := range o["exact"].([]any) {
			if c, ok := countries[code.(string)]; ok {
				names = append(names, c.Name)
			}
		}
		key := map[string]any{"exact": o["exact"], "regions": o["regions"], "continents": o["continents"], "explanation": o["explanation"], "exactNames": names}
		insertChallenge(ctx, o["id"].(string), "origin", i, payload, key)
	}
	for i, o := range raw.SCALE {
		payload := map[string]any{"id": o["id"], "mode": "scale", "question": o["question"], "unit": o["unit"], "category": o["category"], "year": o["year"], "source": o["source"]}
		key := map[string]any{"answer": o["answer"]}
		insertChallenge(ctx, o["id"].(string), "scale", i, payload, key)
		// source/year already public in payload
	}
	for i, o := range raw.MAJORITY {
		payload := map[string]any{"id": o["id"], "mode": "majority", "prompt": o["prompt"], "variant": o["variant"]}
		key := map[string]any{"variant": o["variant"], "answers": o["answers"]}
		insertChallenge(ctx, o["id"].(string), "majority", i, payload, key)
	}
	return nil
}

func insertChallenge(ctx context.Context, id, game string, seedOrder int, payload, key map[string]any) {
	p, _ := json.Marshal(payload)
	k, _ := json.Marshal(key)
	db.Exec(ctx, `insert into challenges(id,game_id,seed_order,payload,answer_key) values($1,$2,$3,$4,$5) on conflict(id) do update set seed_order=excluded.seed_order`, id, game, seedOrder, p, k)
}
