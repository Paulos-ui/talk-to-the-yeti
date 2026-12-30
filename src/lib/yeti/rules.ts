import { LEVELS, type Level } from "./levels";

/**
 * The model gives its opinion of an argument. These rules decide what that
 * opinion is worth, so talking the model into a silly score cannot win a round
 * by itself: he only melts if his weak spot was touched, and warmth per turn
 * is capped.
 */
export const MELT_AT = 100;
export const MAX_LINE_LENGTH = 280;

const MAX_GAIN = 14;
const MAX_LOSS = 20;

export const FACES = ["grumpy", "amused", "offended", "suspicious", "touched", "melting"] as const;
export type Face = (typeof FACES)[number];

export interface Verdict {
  reply: string;
  warmth: number;
  touchedWeakSpot: boolean;
  face: Face;
}

export interface Score {
  warmth: number;
  turns: number;
  touched: boolean;
}

export type Outcome = "talking" | "melted" | "frozen";

export const newScore = (level: Level = LEVELS[0]): Score => ({ warmth: level.start, turns: 0, touched: false });

export function applyVerdict(score: Score, verdict: Pick<Verdict, "warmth" | "touchedWeakSpot">, level: Level = LEVELS[0]): Score {
  const ceiling = verdict.touchedWeakSpot ? level.ceiling : MAX_GAIN;
  const asked = Number.isFinite(verdict.warmth) ? Math.round(verdict.warmth) : 0;
  const change = Math.max(-MAX_LOSS, Math.min(ceiling, asked));
  const touched = score.touched || verdict.touchedWeakSpot;
  // Without the weak spot he can get close, but never all the way.
  const top = touched ? MELT_AT : MELT_AT - 5;
  return {
    warmth: Math.max(0, Math.min(top, score.warmth + change)),
    turns: score.turns + 1,
    touched,
  };
}

export function outcomeOf(score: Score, level: Level = LEVELS[0]): Outcome {
  if (score.touched && score.warmth >= MELT_AT) return "melted";
  return score.turns >= level.tries ? "frozen" : "talking";
}

/** Tidies what the player said. Returns null when there is nothing to judge. */
export function cleanLine(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const line = raw.replace(/[\p{Cc}\p{Cf}]/gu, " ").replace(/\s+/g, " ").trim();
  return line ? line.slice(0, MAX_LINE_LENGTH) : null;
}
