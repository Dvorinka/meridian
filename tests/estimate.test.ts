import { describe, expect, it } from "vitest";
import { inWords, parseEstimate } from "../src/components/ScaleRuler";
import { shareText } from "../src/Results";

describe("parseEstimate reads what people type", () => {
  it.each([
    ["1,200,000", 1_200_000], ["1 200 000", 1_200_000], ["1.2m", 1_200_000], ["4.3 billion", 4.3e9], ["82,7", 82.7],
    ["12", 12], ["0.5", 0.5], ["125k", 125_000], ["6,650", 6650], ["4bn", 4e9], ["-3", -3],
  ])("%s -> %d", (s, v) => expect(parseEstimate(s)).toBeCloseTo(v, 6));
  it.each(["", "abc", "1.2.3", "m", "12x"])("rejects %j", (s) => expect(parseEstimate(s)).toBeNull());
});

describe("inWords", () => {
  it("uses words above a million", () => {
    expect(inWords(124_516_650)).toBe("124.5 million");
    expect(inWords(4.35e12)).toBe("4.35 trillion");
    expect(inWords(6650)).toBe("6,650");
  });
});

describe("shareText", () => {
  it("draws one five-step bar per round and no emoji", () => {
    const t = shareText("orbit", "2026-12-15", 2600, [{ score: 1000 }, { score: 0 }, { score: 600 }, { score: 500 }, { score: 500 }], true);
    expect(t).toBe("Meridian Orbit, 2026-12-15\n2,600 / 5,000\n■■■■■ □□□□□ ■■■□□ ■■■□□ ■■■□□");
  });
});
