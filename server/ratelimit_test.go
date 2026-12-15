package main

import "testing"

func TestLimiter(t *testing.T) {
	l := newLimiter(60, 3) // burst 3
	for i := 0; i < 3; i++ {
		if !l.allow("1.2.3.4") {
			t.Fatalf("request %d should pass", i)
		}
	}
	if l.allow("1.2.3.4") {
		t.Fatal("4th request should be limited")
	}
	if !l.allow("5.6.7.8") {
		t.Fatal("other IP should pass")
	}
}
