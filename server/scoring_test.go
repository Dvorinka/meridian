package main

import (
	"reflect"
	"testing"
)

var orbitIDs = []string{"orbit-prague", "orbit-giza", "orbit-tokyo", "orbit-nyc", "orbit-sydney", "orbit-rio", "orbit-banff", "orbit-marrakech", "orbit-reykjavik", "orbit-anchorage", "orbit-dubai", "orbit-athens"}

func TestPickDailyMatchesTS(t *testing.T) {
	got := pickDailyIds(orbitIDs, "2026-12-13", "orbit", 5)
	want := []string{"orbit-giza", "orbit-prague", "orbit-anchorage", "orbit-dubai", "orbit-reykjavik"}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("got %v want %v", got, want)
	}
}

func TestScoring(t *testing.T) {
	if scoreOrbit(0.01, false) != 1000 || scoreOrbit(10, true) > 800 {
		t.Fatal("orbit bounds")
	}
	prev := 1001
	for _, km := range []float64{0, 1, 10, 100, 1000, 5000, 20000} {
		s := scoreOrbit(km, false)
		if s > prev {
			t.Fatalf("orbit not monotonic at %v", km)
		}
		prev = s
	}
	if scoreScale(100, 100) != 1000 || scoreScale(-1, 100) != 0 || scoreScale(200, 100) >= scoreScale(120, 100) {
		t.Fatal("scale")
	}
	km := haversineKm(LatLng{50.0755, 14.4378}, LatLng{52.52, 13.405})
	if km < 250 || km > 310 {
		t.Fatalf("haversine prague-berlin = %v", km)
	}
	if NormalizeAnswer("  Côca-Cola ") != "coca cola" || NormalizeAnswer("Czech  Republic") != "czech republic" {
		t.Fatal("normalize")
	}
}
