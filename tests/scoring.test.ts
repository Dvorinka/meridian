import { describe, expect, it } from "vitest";
import { haversineKm, normalizeAnswer, pickDaily, scoreOrbit, scoreScale } from "../src/engine/scoring";
import { MAJORITY, ORBIT, SCALE } from "../src/content";

describe("orbit scoring", () => {
  it("is monotonic and bounded", () => {
    const d = [0, 1, 10, 100, 1000, 5000, 20000];
    const s = d.map((x) => scoreOrbit(x));
    expect(s[0]).toBe(1000);
    for (let i = 1; i < s.length; i++) expect(s[i]).toBeLessThanOrEqual(s[i - 1]);
    expect(s[s.length - 1]).toBeLessThan(100);
  });
  it("caps hinted rounds at 800", () => expect(scoreOrbit(10, true)).toBeLessThanOrEqual(800));
  it("haversine Prague-Berlin ~280km", () => {
    const km = haversineKm({ lat: 50.0755, lng: 14.4378 }, { lat: 52.52, lng: 13.405 });
    expect(km).toBeGreaterThan(250); expect(km).toBeLessThan(310);
  });
});
describe("scale scoring", () => {
  it("exact = 1000, 2x off scores low, negative = 0", () => {
    expect(scoreScale(100, 100)).toBe(1000);
    expect(scoreScale(200, 100)).toBeLessThan(scoreScale(120, 100));
    expect(scoreScale(-5, 100)).toBe(0);
  });
});
describe("daily determinism", () => {
  it("same date+mode gives same set; count respected", () => {
    const a = pickDaily(ORBIT, "2026-12-13", "orbit", 5).map((x) => x.id);
    const b = pickDaily(ORBIT, "2026-12-13", "orbit", 5).map((x) => x.id);
    expect(a).toEqual(b); expect(a).toHaveLength(5); expect(new Set(a).size).toBe(5);
  });
});
describe("content invariants", () => {
  it("every SCALE answer positive with source+year", () => { for (const c of SCALE) { expect(c.answer).toBeGreaterThan(0); expect(c.source.length).toBeGreaterThan(0); expect(c.year).toBeGreaterThanOrEqual(1900); if (c.category === "Population" || c.category === "Economy") expect(c.year).toBeGreaterThan(2019); } });
  it("content depth floors met", () => { expect(ORBIT.length).toBeGreaterThanOrEqual(20); expect(SCALE.length).toBeGreaterThanOrEqual(12); });
  it("majority shares sum <= 1 and aliases normalize", () => {
    for (const c of MAJORITY) expect(c.answers.reduce((s, a) => s + a.share, 0)).toBeLessThanOrEqual(1.01);
    expect(normalizeAnswer("  Czech  Republic ")).toBe("czech republic");
    expect(normalizeAnswer("Côca-Cola")).toBe("coca cola");
  });
});
