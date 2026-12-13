package main

import (
	"math"
	"regexp"
	"strings"
	"unicode"
)

// Scoring mirrors src/engine/scoring.ts (SCORING_VERSION v1). Keep in lockstep; both have tests.

type LatLng struct {
	Lat float64 `json:"lat"`
	Lng float64 `json:"lng"`
}

func haversineKm(a, b LatLng) float64 {
	const R = 6371
	d := func(x float64) float64 { return x * math.Pi / 180 }
	h := math.Sin(d(b.Lat-a.Lat)/2)*math.Sin(d(b.Lat-a.Lat)/2) +
		math.Cos(d(a.Lat))*math.Cos(d(b.Lat))*math.Sin(d(b.Lng-a.Lng)/2)*math.Sin(d(b.Lng-a.Lng)/2)
	return 2 * R * math.Asin(math.Sqrt(h))
}

func scoreOrbit(km float64, hint bool) int {
	if km <= 0.05 {
		return 1000
	}
	raw := int(math.Round(1000 * math.Exp(-math.Pow(km/1500, 0.65))))
	if hint && raw > 800 {
		return 800
	}
	return raw
}

func scaleError(guess, truth float64) float64 {
	if truth == 0 {
		return math.Abs(guess)
	}
	return math.Abs(guess-truth) / math.Abs(truth)
}

func scoreScale(guess, truth float64) int {
	if guess < 0 || math.IsNaN(guess) || math.IsInf(guess, 0) {
		return 0
	}
	return int(math.Round(1000 * math.Exp(-scaleError(guess, truth)*3)))
}

var accentFold = map[rune]rune{
	'à': 'a', 'á': 'a', 'â': 'a', 'ã': 'a', 'ä': 'a', 'å': 'a', 'ç': 'c', 'è': 'e', 'é': 'e', 'ê': 'e', 'ë': 'e',
	'ì': 'i', 'í': 'i', 'î': 'i', 'ï': 'i', 'ñ': 'n', 'ò': 'o', 'ó': 'o', 'ô': 'o', 'õ': 'o', 'ö': 'o', 'ø': 'o',
	'ù': 'u', 'ú': 'u', 'û': 'u', 'ü': 'u', 'ý': 'y', 'ÿ': 'y', 'š': 's', 'č': 'c', 'ž': 'z', 'ř': 'r', 'ď': 'd',
	'ť': 't', 'ň': 'n', 'ě': 'e', 'ů': 'u', 'ł': 'l', 'đ': 'd', 'ß': 's', 'æ': 'a', 'œ': 'o',
}

var nonAlnum = regexp.MustCompile(`[^a-z0-9 ]+`)
var multiSpace = regexp.MustCompile(`\s+`)

// NormalizeAnswer matches TS normalizeAnswer for Latin-script input (diacritic folding, not full NFKD - ponytail: upgrade to golang.org/x/text/runes if non-Latin aliases land).
func NormalizeAnswer(s string) string {
	var b strings.Builder
	for _, r := range strings.ToLower(s) {
		if f, ok := accentFold[r]; ok {
			r = f
		}
		if unicode.Is(unicode.Mn, r) {
			continue
		}
		b.WriteRune(r)
	}
	return strings.TrimSpace(multiSpace.ReplaceAllString(nonAlnum.ReplaceAllString(b.String(), " "), " "))
}

// FNV-1a 32 + mulberry32 - identical to TS pickDaily so published sets match prototype seeding.
func hashSeed(s string) uint32 {
	h := uint32(2166136261)
	for i := 0; i < len(s); i++ {
		h ^= uint32(s[i])
		h *= 16777619
	}
	return h
}

type rng struct{ a uint32 }

func (r *rng) next() float64 {
	r.a += 0x6d2b79f5
	t := (r.a ^ (r.a >> 15)) * (1 | r.a)
	t = (t + ((t ^ (t >> 7)) * (61 | t))) ^ t
	return float64(t^(t>>14)) / 4294967296
}

// pickDailyIds mirrors TS pickDaily (Fisher-Yates over the seeded PRNG).
func pickDailyIds(ids []string, dateISO, mode string, count int) []string {
	r := &rng{a: hashSeed(dateISO + ":" + mode)}
	arr := append([]string(nil), ids...)
	for i := len(arr) - 1; i > 0; i-- {
		j := int(r.next() * float64(i+1))
		arr[i], arr[j] = arr[j], arr[i]
	}
	if count > len(arr) {
		count = len(arr)
	}
	return arr[:count]
}
