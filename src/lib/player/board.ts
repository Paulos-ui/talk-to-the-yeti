import { profileOf } from "./profile";

export interface Standing { address: string; wins: number; best: number }

export const BOARD_SIZE = 10;

/** Most wins first, then the longest run of days, then whoever got there first. */
export function standings(paid: readonly { winner: string; at: number }[], now: number, size = BOARD_SIZE): Standing[] {
  const players = new Map<string, number[]>();
  for (const { winner, at } of paid) players.set(winner, [...(players.get(winner) ?? []), at]);
  return [...players]
    .map(([address, wins]) => ({ address, wins: wins.length, best: profileOf(wins, now).best, last: Math.max(...wins) }))
    .sort((a, b) => b.wins - a.wins || b.best - a.best || a.last - b.last)
    .slice(0, size)
    .map(({ address, wins, best }) => ({ address, wins, best }));
}
