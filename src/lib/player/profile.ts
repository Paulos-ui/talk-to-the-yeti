import { isOpen, LEVELS, type Level } from "@/lib/yeti/levels";

const DAY_MS = 86_400_000;

export interface Profile {
  wins: number;
  /** Days in a row with a win. Still alive the day after, until that day ends. */
  streak: number;
  best: number;
  wonToday: boolean;
  highest: Level;
  next: Level | null;
}

/** Everything a profile shows, worked out from the times of your paid wins. Days are UTC, as in the contract. */
export function profileOf(wins: number[], now: number): Profile {
  const today = Math.floor(now / DAY_MS);
  const days = [...new Set(wins.map((at) => Math.floor(at / DAY_MS)))].sort((a, b) => a - b);
  let best = 0;
  let run = 0;
  days.forEach((day, i) => {
    run = day - 1 === days[i - 1] ? run + 1 : 1;
    best = Math.max(best, run);
  });
  const last = days.at(-1) ?? -Infinity;
  return {
    wins: wins.length,
    streak: today - last <= 1 ? run : 0,
    best,
    wonToday: last === today,
    highest: LEVELS.findLast((level) => isOpen(level, wins.length)) ?? LEVELS[0],
    next: LEVELS.find((level) => !isOpen(level, wins.length)) ?? null,
  };
}
