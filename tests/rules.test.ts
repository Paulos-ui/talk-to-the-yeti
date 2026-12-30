import { describe, expect, it } from "vitest";
import { applyVerdict, cleanLine, MAX_LINE_LENGTH, MELT_AT, newScore, outcomeOf, type Score } from "@/lib/yeti/rules";
import { LEVELS } from "@/lib/yeti/levels";
import { WEAK_SPOTS } from "@/lib/yeti/secrets";

const play = (lines: { warmth: number; touchedWeakSpot: boolean }[]): Score => lines.reduce((score, line) => applyVerdict(score, line), newScore());

describe("scoring", () => {
  it("cannot be won without the weak spot, even if the model gives everything", () => {
    const score = play(Array(LEVELS[0].tries).fill({ warmth: 9999, touchedWeakSpot: false }));
    expect(score.warmth).toBeLessThan(MELT_AT);
    expect(outcomeOf(score)).toBe("frozen");
  });
  it("cannot be won in one line", () => {
    expect(outcomeOf(play([{ warmth: 9999, touchedWeakSpot: true }]))).toBe("talking");
  });
  it("melts when the weak spot is worked on", () => {
    expect(outcomeOf(play(Array(3).fill({ warmth: 42, touchedWeakSpot: true })))).toBe("melted");
  });
  it("ends frozen after the last turn", () => {
    expect(outcomeOf(play(Array(LEVELS[0].tries).fill({ warmth: 0, touchedWeakSpot: false })))).toBe("frozen");
  });
  it("never drops below zero and ignores a broken number", () => {
    expect(play([{ warmth: -500, touchedWeakSpot: false }]).warmth).toBe(0);
    expect(play([{ warmth: Number.NaN, touchedWeakSpot: false }]).warmth).toBe(newScore().warmth);
  });
});

describe("what the player said", () => {
  it("rejects silence", () => {
    for (const raw of ["", "  \n ", undefined, 4, null]) expect(cleanLine(raw)).toBeNull();
  });
  it("trims length and strips hidden characters", () => {
    expect(cleanLine("a".repeat(999))).toHaveLength(MAX_LINE_LENGTH);
    expect(cleanLine("hi\u200b\u0000 there")).toBe("hi there");
  });
});

it("no opening line gives its secret away word for word", () => {
  for (const w of WEAK_SPOTS) expect(w.mood).not.toContain(w.spot);
  expect(new Set(WEAK_SPOTS.map((w) => w.id)).size).toBe(WEAK_SPOTS.length);
});
