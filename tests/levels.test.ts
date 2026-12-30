import { describe, expect, it } from "vitest";
import { profileOf } from "@/lib/player/profile";
import { transcriptOf } from "@/lib/round/seal";
import { winsIn, type Page } from "@/lib/sui/wins";
import { isOpen, levelOf, LEVELS } from "@/lib/yeti/levels";
import { applyVerdict, newScore, outcomeOf } from "@/lib/yeti/rules";

describe("levels", () => {
  it("leave the first one exactly as it was, and free", () => {
    expect(LEVELS[0]).toMatchObject({ wins: 0, seconds: 150, tries: 6, start: 10, ceiling: 42, pace: 1, icicles: 6 });
    for (const odd of [undefined, 0, 9, "2", null]) expect(levelOf(odd)).toBe(LEVELS[0]);
  });
  it("each one is harder than the last", () => {
    LEVELS.slice(1).forEach((level, i) => {
      const before = LEVELS[i]!;
      expect(level.wins).toBeGreaterThan(before.wins);
      expect(level.seconds).toBeLessThan(before.seconds);
      expect(level.pace).toBeGreaterThan(before.pace);
      expect(level.ceiling).toBeLessThan(before.ceiling);
      expect(level.tries).toBeLessThanOrEqual(before.tries);
    });
  });
  it.each(LEVELS)("$name can be won in three great lines, never in two, and never without his soft spot", (level) => {
    const play = (count: number, touchedWeakSpot: boolean) =>
      outcomeOf(Array(count).fill({ warmth: 42, touchedWeakSpot }).reduce((s, v) => applyVerdict(s, v, level), newScore(level)), level);
    expect(play(2, true)).toBe("talking");
    expect(play(3, true)).toBe("melted");
    expect(play(level.tries, false)).toBe("frozen");
  });
  it("open with wins", () => {
    expect(LEVELS.filter((l) => isOpen(l, 3)).map((l) => l.name)).toEqual(["Fresh Snow", "Cold Snap", "Blizzard"]);
  });
  it("are written into the conversation's hash, except the first", () => {
    const round = { roundId: "ab", history: [] };
    expect(transcriptOf(round)).toBe('{"round":"ab","talk":[]}');
    expect(transcriptOf({ ...round, level: 3 })).toBe('{"round":"ab","level":3,"talk":[]}');
  });
});

describe("a profile", () => {
  const day = (n: number, hour = 12) => (20_000 + n) * 86_400_000 + hour * 3_600_000;
  it("starts empty", () => {
    expect(profileOf([], day(0))).toMatchObject({ wins: 0, streak: 0, best: 0, wonToday: false, highest: LEVELS[0], next: LEVELS[1] });
  });
  it("counts days in a row, not wins in a day", () => {
    expect(profileOf([day(1), day(1, 13), day(2), day(3)], day(3, 20))).toMatchObject({ wins: 4, streak: 3, best: 3, wonToday: true });
  });
  it("keeps a streak alive through the next day, then drops it", () => {
    const wins = [day(1), day(2)];
    expect(profileOf(wins, day(3, 23))).toMatchObject({ streak: 2, wonToday: false });
    expect(profileOf(wins, day(4, 0))).toMatchObject({ streak: 0, best: 2 });
  });
  it("remembers the best run, in any order", () => {
    expect(profileOf([day(9), day(2), day(1), day(3)], day(9))).toMatchObject({ streak: 1, best: 3 });
  });
  it("has nothing left to open at the top", () => {
    expect(profileOf(Array(10).fill(day(1)), day(1))).toMatchObject({ highest: LEVELS.at(-1), next: null });
  });
});

it("only counts payouts that went through, from this chest", () => {
  const event = (pkg: string, winner: string | null) => ({ contents: { type: { repr: `0x${pkg.padStart(64, "0")}::chest::RoundSettled` }, json: { winner } } });
  const tx = (status: string, ...nodes: ReturnType<typeof event>[]) => ({ effects: { status, timestamp: "2026-12-29T13:28:56.493Z", events: { nodes } } });
  const page: Page = {
    pageInfo: { hasNextPage: false, endCursor: null },
    nodes: [tx("SUCCESS", event("a", "0x1")), tx("FAILURE", event("a", "0x1")), tx("SUCCESS", event("b", "0x1")), tx("SUCCESS", event("a", null)), { effects: null }],
  };
  expect(winsIn(page, "0xa")).toEqual([{ winner: `0x${"1".padStart(64, "0")}`, at: Date.parse("2026-12-29T13:28:56.493Z") }]);
});
