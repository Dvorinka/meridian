package main

import (
	"encoding/json"
	"math"
)

// scoreAnswer mirrors TS scoreChallenge. Returns score (0..1000) and the reveal payload (safe to show after submission).
func scoreAnswer(ch Challenge, ans Answer) (int, json.RawMessage) {
	switch ch.GameID {
	case "orbit":
		var key struct {
			Coords    LatLng `json:"coords"`
			Name      string `json:"name"`
			Continent string `json:"continent"`
			Blurb     string `json:"blurb"`
		}
		json.Unmarshal(ch.AnswerKey, &key)
		at := LatLng{}
		if ans.At != nil {
			at = *ans.At
		} else if ans.Lat != nil && ans.Lng != nil {
			at = LatLng{*ans.Lat, *ans.Lng}
		}
		km := haversineKm(at, key.Coords)
		reveal := map[string]any{"name": key.Name, "coords": key.Coords, "continent": key.Continent, "blurb": key.Blurb, "distanceKm": math.Round(km*10) / 10}
		return scoreOrbit(km, ans.Hint), mustJSON(reveal)
	case "scale":
		var key struct {
			Answer float64 `json:"answer"`
		}
		json.Unmarshal(ch.AnswerKey, &key)
		var pay struct {
			Unit   string `json:"unit"`
			Year   int    `json:"year"`
			Source string `json:"source"`
		}
		json.Unmarshal(ch.Payload, &pay)
		v := 0.0
		if ans.Value != nil {
			v = *ans.Value
		}
		reveal := map[string]any{"answer": key.Answer, "unit": pay.Unit, "year": pay.Year, "source": pay.Source, "errorPct": math.Round(scaleError(v, key.Answer)*1000) / 10}
		return scoreScale(v, key.Answer), mustJSON(reveal)
	case "origin":
		var key struct {
			Exact       []string `json:"exact"`
			Regions     []string `json:"regions"`
			Continents  []string `json:"continents"`
			Explanation string   `json:"explanation"`
			ExactNames  []string `json:"exactNames"`
		}
		json.Unmarshal(ch.AnswerKey, &key)
		score := 0
		label := "MISS"
		contains := func(list []string, s string) bool {
			for _, x := range list {
				if x == s {
					return true
				}
			}
			return false
		}
		if contains(key.Exact, ans.Code) {
			score, label = 1000, "EXACT"
		} else if g, ok := countries[ans.Code]; ok && contains(key.Regions, g.Region) {
			score, label = 600, "REGION"
		} else if g, ok := countries[ans.Code]; ok && contains(key.Continents, g.Continent) {
			score, label = 300, "CONTINENT"
		}
		return score, mustJSON(map[string]any{"label": label, "explanation": key.Explanation, "exactNames": key.ExactNames})
	case "majority":
		var key struct {
			Variant string `json:"variant"`
			Answers []struct {
				Canonical string   `json:"canonical"`
				Aliases   []string `json:"aliases"`
				Share     float64  `json:"share"`
			} `json:"answers"`
		}
		json.Unmarshal(ch.AnswerKey, &key)
		n := NormalizeAnswer(ans.Text)
		var hit *struct {
			Canonical string   `json:"canonical"`
			Aliases   []string `json:"aliases"`
			Share     float64  `json:"share"`
		}
		top := 0.0
		dist := []map[string]any{}
		for i := range key.Answers {
			a := &key.Answers[i]
			if a.Share > top {
				top = a.Share
			}
			dist = append(dist, map[string]any{"canonical": a.Canonical, "share": a.Share})
			for _, al := range a.Aliases {
				if NormalizeAnswer(al) == n {
					hit = a
				}
			}
		}
		if hit == nil {
			return 0, mustJSON(map[string]any{"label": "NOT LISTED", "distribution": dist})
		}
		score := 0
		if key.Variant == "rarity" {
			score = int(math.Round(1000 * (1 - hit.Share)))
		} else if top > 0 {
			score = int(math.Round(1000 * hit.Share / top))
		}
		return score, mustJSON(map[string]any{"canonical": hit.Canonical, "share": hit.Share, "distribution": dist})
	}
	return 0, json.RawMessage(`{}`)
}

func mustJSON(v any) json.RawMessage { b, _ := json.Marshal(v); return b }
