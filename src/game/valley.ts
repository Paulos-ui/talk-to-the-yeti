/** The shape and rules of the valley, as plain numbers. No drawing here. */
export const ARENA = { x: 0, z: 5, radius: 30 } as const;
export const LOFI_Z = -44;
/** Where his ears are, projected on the ground. */
export const EARS = { x: 0, z: -36, reach: 27 } as const;
export const ROUND_SECONDS = 150;
export const HIT_COSTS_SECONDS = 6;
export const GRAVITY = 34;
export const RUN_SPEED = 13;
export const JUMP_SPEED = 13.5;

export interface Spot { x: number; z: number }

export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const smooth = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Flat where you run, rolling hills outside it. */
export function heightAt(x: number, z: number): number {
  const away = Math.hypot(x - ARENA.x, z - ARENA.z);
  const hills = 7 + 4 * Math.sin(x * 0.07 + 1.3) + 3 * Math.cos(z * 0.09) + 1.6 * Math.sin((x + z) * 0.17);
  // The ground stays low towards Lofi, so nothing hides him.
  const towardsHim = smooth(-14, -34, z) * smooth(34, 18, Math.abs(x));
  return smooth(ARENA.radius + 2, ARENA.radius + 36, away) * hills * (1 - towardsHim);
}

export function keepInArena(p: Spot): Spot {
  const dx = p.x - ARENA.x;
  const dz = p.z - ARENA.z;
  const d = Math.hypot(dx, dz);
  if (d <= ARENA.radius) return p;
  return { x: ARENA.x + (dx / d) * ARENA.radius, z: ARENA.z + (dz / d) * ARENA.radius };
}

export function pushOut(p: Spot, rock: Spot & { r: number }, own: number): Spot {
  const dx = p.x - rock.x;
  const dz = p.z - rock.z;
  const d = Math.hypot(dx, dz);
  const gap = rock.r + own;
  if (d >= gap) return p;
  if (d < 1e-6) return { x: rock.x + gap, z: rock.z };
  return { x: rock.x + (dx / d) * gap, z: rock.z + (dz / d) * gap };
}

export const inEarshot = (p: Spot) => Math.hypot(p.x - EARS.x, p.z - EARS.z) <= EARS.reach;

/** A ground wave hits only if it swept past your feet this frame and you were not in the air. */
export function waveHits(before: number, after: number, distance: number, feet: number): boolean {
  return feet < 0.7 && distance > before && distance <= after;
}

/** Where a thrown block lands, and when. */
export function landing(from: { x: number; y: number; z: number }, v: { x: number; y: number; z: number }): Spot & { time: number } {
  const time = (v.y + Math.sqrt(v.y * v.y + 2 * GRAVITY * Math.max(0, from.y))) / GRAVITY;
  return { x: from.x + v.x * time, z: from.z + v.z * time, time };
}

/** How many of his ice blocks are still holding at this warmth (10 to 100). */
export const blocksLeft = (total: number, warmth: number) => Math.round(total * Math.max(0, Math.min(1, (100 - warmth) / 90)));

/** Eight places for the keepsakes, all outside earshot, in a new order each round. */
export function scatter(count: number, random: () => number): Spot[] {
  const places: Spot[] = Array.from({ length: count }, (_, i) => {
    const turn = Math.PI * (0.04 + (0.92 * i) / (count - 1));
    const r = i % 2 ? 24 : 15.5;
    return { x: ARENA.x + Math.cos(turn) * r, z: ARENA.z - 5 + Math.sin(turn) * r + 2 };
  });
  for (let i = places.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [places[i], places[j]] = [places[j]!, places[i]!];
  }
  return places;
}
