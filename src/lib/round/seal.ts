import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import type { Exchange } from "@/lib/yeti/brain";
import type { Known } from "@/lib/yeti/memory";
import type { Score } from "@/lib/yeti/rules";

/**
 * A round lives in an encrypted ticket the browser carries between requests.
 * The browser cannot read it (it holds the weak spot) or change it.
 */
export interface RoundState {
  roundId: string;
  weakSpotId: string;
  salt: string;
  openedAt: number;
  /** Which climb this is. Missing means the first. */
  level?: number;
  /** Set when he has met this player before. */
  known?: Known;
  score: Score;
  history: Exchange[];
  /** True once Sui has accepted the hash of the weak spot. */
  onChain: boolean;
}

export const ROUND_LIFETIME_MS = 12 * 60_000;

export class TicketError extends Error {}

function key(): Buffer {
  const secret = process.env.ROUND_SECRET;
  if (!secret || secret.length < 32) throw new Error("ROUND_SECRET must be at least 32 characters.");
  return createHash("sha256").update(secret).digest();
}

export function seal(state: RoundState): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([cipher.update(JSON.stringify(state), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url");
}

export function unseal(ticket: unknown, now = Date.now()): RoundState {
  if (typeof ticket !== "string" || ticket.length > 20_000) throw new TicketError("That round ticket is not valid.");
  let state: RoundState;
  try {
    const raw = Buffer.from(ticket, "base64url");
    const decipher = createDecipheriv("aes-256-gcm", key(), raw.subarray(0, 12), { authTagLength: 16 });
    decipher.setAuthTag(raw.subarray(12, 28));
    state = JSON.parse(Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8"));
  } catch {
    throw new TicketError("That round ticket is not valid.");
  }
  if (now - state.openedAt > ROUND_LIFETIME_MS) throw new TicketError("That round has expired.");
  return state;
}

/** The exact bytes whose hash is locked in on Sui, and revealed at the end. */
export function secretText(state: Pick<RoundState, "salt">, spot: string): string {
  return `${state.salt}:${spot}`;
}

export function sha256(text: string): Buffer {
  return createHash("sha256").update(text, "utf8").digest();
}

export function transcriptOf(state: Pick<RoundState, "roundId" | "history" | "level">): string {
  return JSON.stringify({ round: state.roundId, ...(state.level && { level: state.level }), talk: state.history.map((t) => (t.holding ? [t.player, t.yeti, t.holding] : [t.player, t.yeti])) });
}

/**
 * Each ticket works once, so a bad line cannot be taken back by replaying the
 * ticket from before it. Held in memory: see Limitations in the README.
 */
const used = new Map<string, number>();

export function spendTicket(ticket: string, now = Date.now()): boolean {
  for (const [k, at] of used) if (now - at > ROUND_LIFETIME_MS) used.delete(k);
  const id = sha256(ticket).toString("base64url");
  if (used.has(id)) return false;
  used.set(id, now);
  return true;
}

export function returnTicket(ticket: string): void {
  used.delete(sha256(ticket).toString("base64url"));
}
