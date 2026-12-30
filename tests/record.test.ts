import { createHash } from "node:crypto";
import { expect, describe, it } from "vitest";
import { standings } from "@/lib/player/board";
import { hashOf, lockedIn } from "@/lib/sui/proof";
import { greeting, reminder } from "@/lib/yeti/memory";
import { WEAK_SPOTS } from "@/lib/yeti/secrets";

const day = (n: number) => (20_000 + n) * 86_400_000;

describe("the leaderboard", () => {
  it("puts most wins first, then the longest run, then whoever got there first", () => {
    const paid = [
      { winner: "late", at: day(9) }, { winner: "early", at: day(1) },
      { winner: "steady", at: day(1) }, { winner: "steady", at: day(2) },
      { winner: "busy", at: day(3) }, { winner: "busy", at: day(3) + 1 },
      { winner: "top", at: day(1) }, { winner: "top", at: day(5) }, { winner: "top", at: day(7) },
    ];
    expect(standings(paid, day(9)).map((p) => p.address)).toEqual(["top", "steady", "busy", "early", "late"]);
    expect(standings(paid, day(9))[1]).toEqual({ address: "steady", wins: 2, best: 2 });
    expect(standings(paid, day(9), 2)).toHaveLength(2);
    expect(standings([], day(9))).toEqual([]);
  });
});

describe("Lofi's memory", () => {
  it("greets a stranger with nothing extra", () => {
    expect(greeting({ wins: 0, streak: 0 })).toBe("");
    expect(reminder({ wins: 0, streak: 0 })).toBe("");
  });
  it("knows your record", () => {
    expect(greeting({ wins: 1, streak: 1 })).toContain("once");
    expect(greeting({ wins: 2, streak: 0 })).toContain("twice");
    expect(greeting({ wins: 7, streak: 1 })).toContain("7 times");
    expect(greeting({ wins: 7, streak: 3 })).toContain("3 days running");
  });
  it("never lets a record win the round or leak the secret", () => {
    const text = reminder({ wins: 9, streak: 4 });
    expect(text).toContain("changes nothing about how you judge");
    for (const { spot } of WEAK_SPOTS) expect(greeting({ wins: 9, streak: 4 }) + text).not.toContain(spot);
  });
});

describe("checking a round", () => {
  const opened = (status: string, type: string, hash: string) => ({ status, timestamp: "2026-12-30T12:37:09.017Z", events: { nodes: [{ contents: { type: { repr: type }, json: { secret_hash: hash } } }] } });
  const digest = (text: string) => createHash("sha256").update(text).digest();
  it("gives the hash that was locked in for the true soft spot, and only for it", async () => {
    const locked = lockedIn(opened("SUCCESS", "0xa::chest::RoundOpened", digest("salt:soup").toString("base64")));
    expect(locked).toEqual({ hash: digest("salt:soup").toString("hex"), at: Date.parse("2026-12-30T12:37:09.017Z") });
    expect(await hashOf("salt", "soup")).toBe(locked?.hash);
    expect(await hashOf("salt", "cake")).not.toBe(locked?.hash);
  });
  it("accepts nothing but a finished opening", () => {
    expect(lockedIn(null)).toBeNull();
    expect(lockedIn(opened("FAILURE", "0xa::chest::RoundOpened", "AA=="))).toBeNull();
    expect(lockedIn(opened("SUCCESS", "0xa::chest::RoundSettled", "AA=="))).toBeNull();
  });
});
