/**
 * Five climbs. The first is the whole game and needs no wallet. The others
 * open as you win, and change only what is listed here.
 */
export interface Level {
  id: number;
  name: string;
  /** Paid wins needed before it opens. */
  wins: number;
  seconds: number;
  tries: number;
  /** How warm he is when you wake him, out of 100. */
  start: number;
  /** The most one line can warm him, once it reaches his soft spot. */
  ceiling: number;
  /** How much sooner he attacks again. */
  pace: number;
  icicles: number;
}

export const LEVELS: readonly [Level, ...Level[]] = [
  { id: 1, name: "Fresh Snow", wins: 0, seconds: 150, tries: 6, start: 10, ceiling: 42, pace: 1, icicles: 6 },
  { id: 2, name: "Cold Snap", wins: 1, seconds: 140, tries: 6, start: 5, ceiling: 40, pace: 1.2, icicles: 7 },
  { id: 3, name: "Blizzard", wins: 3, seconds: 130, tries: 5, start: 0, ceiling: 38, pace: 1.4, icicles: 8 },
  { id: 4, name: "Avalanche", wins: 6, seconds: 120, tries: 5, start: 0, ceiling: 36, pace: 1.7, icicles: 9 },
  { id: 5, name: "Deep Freeze", wins: 10, seconds: 105, tries: 4, start: 0, ceiling: 35, pace: 2, icicles: 10 },
];

/** Anything unknown is the first level. */
export const levelOf = (id: unknown): Level => LEVELS.find((level) => level.id === id) ?? LEVELS[0];

export const isOpen = (level: Level, wins: number) => wins >= level.wins;
