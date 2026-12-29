import { describe, expect, it } from "vitest";
import { ARENA, blocksLeft, EARS, heightAt, inEarshot, keepInArena, landing, pushOut, scatter, seeded, waveHits } from "@/game/valley";
import { isKeepsake, KEEPSAKES } from "@/lib/yeti/keepsakes";
import { WEAK_SPOTS } from "@/lib/yeti/secrets";

describe("the valley", () => {
  it("is flat wherever you can run", () => {
    for (let a = 0; a < 6.3; a += 0.3) expect(heightAt(ARENA.x + Math.cos(a) * ARENA.radius, ARENA.z + Math.sin(a) * ARENA.radius)).toBeCloseTo(0);
  });
  it("keeps you inside and out of rocks", () => {
    const p = keepInArena({ x: 500, z: 500 });
    expect(Math.hypot(p.x - ARENA.x, p.z - ARENA.z)).toBeCloseTo(ARENA.radius);
    const q = pushOut({ x: 0.1, z: 0 }, { x: 0, z: 0, r: 1 }, 0.5);
    expect(Math.hypot(q.x, q.z)).toBeCloseTo(1.5);
    expect(pushOut({ x: 0, z: 0 }, { x: 0, z: 0, r: 1 }, 0.5).x).toBeCloseTo(1.5);
  });
  it("lets you stand where he can hear you", () => {
    expect(inEarshot(keepInArena({ x: EARS.x, z: EARS.z }))).toBe(true);
    expect(inEarshot({ x: 0, z: 25 })).toBe(false);
  });
  it("can be jumped over", () => {
    expect(waveHits(9.8, 10.1, 10, 0)).toBe(true);
    expect(waveHits(9.8, 10.1, 10, 1.5)).toBe(false);
    expect(waveHits(10.1, 10.4, 10, 0)).toBe(false);
  });
  it("lands ice where the mark says", () => {
    const from = { x: 0, y: 20, z: -30 };
    const v = { x: 3, y: 10, z: 8 };
    const { x, z, time } = landing(from, v);
    expect(from.y + v.y * time - 17 * time * time).toBeCloseTo(0);
    expect([x, z]).toEqual([3 * time, -30 + 8 * time]);
  });
  it("loses ice as he warms", () => {
    expect(blocksLeft(46, 10)).toBe(46);
    expect(blocksLeft(46, 100)).toBe(0);
    expect(blocksLeft(46, 0)).toBe(46);
    expect(blocksLeft(46, 60)).toBeLessThan(blocksLeft(46, 40));
  });
  it("hides every keepsake in reach, out of earshot and apart", () => {
    const spots = scatter(8, seeded(1));
    spots.forEach((s, i) => {
      expect(Math.hypot(s.x - ARENA.x, s.z - ARENA.z)).toBeLessThan(ARENA.radius - 1);
      expect(inEarshot(s)).toBe(false);
      spots.slice(i + 1).forEach((o) => expect(Math.hypot(s.x - o.x, s.z - o.z)).toBeGreaterThan(4));
    });
  });
});

describe("keepsakes", () => {
  it("has exactly one for every weak spot", () => {
    expect(Object.keys(KEEPSAKES).sort()).toEqual(WEAK_SPOTS.map((w) => w.id).sort());
  });
  it("rejects anything else", () => {
    expect(isKeepsake("soup")).toBe(true);
    for (const bad of ["toString", "", null, 3, { soup: 1 }]) expect(isKeepsake(bad)).toBe(false);
  });
});
