import { describe, expect, it } from "vitest";
import { payloadToChallenge, toServerAnswer } from "../src/api";

describe("toServerAnswer maps frontend Answer onto Go shape", () => {
  it("pin carries hint", () => expect(toServerAnswer({ kind: "pin", at: { lat: 1, lng: 2 }, hintUsed: true })).toEqual({ kind: "pin", at: { lat: 1, lng: 2 }, hint: true }));
  it("country/number/text", () => {
    expect(toServerAnswer({ kind: "country", code: "JP" })).toEqual({ kind: "country", code: "JP" });
    expect(toServerAnswer({ kind: "number", value: 42 })).toEqual({ kind: "number", value: 42 });
    expect(toServerAnswer({ kind: "text", value: "Paris" })).toEqual({ kind: "text", text: "Paris" });
  });
});
describe("payloadToChallenge defaults answer fields", () => {
  it("scale payload has no answer -> 0 placeholder, question kept", () => {
    const c = payloadToChallenge("scale", { id: "s1", mode: "scale", question: "How many?", unit: "km", category: "Nature", year: 2024, source: "X" });
    expect(c).toMatchObject({ id: "s1", question: "How many?", answer: 0 });
  });
  it("majority payload has no answers -> [] placeholder", () => {
    const c = payloadToChallenge("majority", { id: "m1", mode: "majority", prompt: "Name one.", variant: "rarity" });
    expect(c).toMatchObject({ id: "m1", answers: [] });
  });
});
