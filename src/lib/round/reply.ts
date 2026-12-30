import type { Standing } from "@/lib/player/board";
import type { Face, Outcome } from "@/lib/yeti/rules";

/** What the browser and server say to each other. */
export interface OpenedRound {
  ticket: string;
  mood: string;
  secretHash: string;
  /** Null when no chest is connected: the round is for practice, with no prize. */
  openedTx: string | null;
}

/** When each of a player's paid wins landed on Sui, in milliseconds. */
export interface PlayerWins {
  wins: number[];
}

export interface Board {
  top: Standing[];
}

export interface SaidLine {
  ticket: string;
  line: string;
  reply: string;
  face: Face;
  warmth: number;
  outcome: Outcome;
}

export interface EndedRound {
  outcome: "melted" | "frozen";
  spot: string;
  salt: string;
  settledTx: string | null;
}

export interface Problem {
  problem: string;
  /** False when this round cannot go on. */
  canRetry: boolean;
}

export function problem(message: string, status: number, canRetry = true): Response {
  return Response.json({ problem: message, canRetry } satisfies Problem, { status });
}
