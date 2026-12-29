import { randomBytes } from "node:crypto";
import { allow, visitor } from "@/lib/round/limit";
import { problem, type OpenedRound } from "@/lib/round/reply";
import { seal, secretText, sha256, type RoundState } from "@/lib/round/seal";
import { chestIsConnected, openRound } from "@/lib/sui/chest";
import { NEW_SCORE } from "@/lib/yeti/rules";
import { pickWeakSpot } from "@/lib/yeti/secrets";

export async function POST(request: Request) {
  if (!allow(`open:${visitor(request)}`, 12, 10 * 60_000)) {
    return problem("Lofi needs a breather from you. Try again in a few minutes.", 429);
  }
  const weakSpot = pickWeakSpot();
  const id = randomBytes(16);
  const state: RoundState = {
    roundId: id.toString("hex"),
    weakSpotId: weakSpot.id,
    salt: randomBytes(16).toString("hex"),
    openedAt: Date.now(),
    score: NEW_SCORE,
    history: [],
    onChain: false,
  };
  const secretHash = sha256(secretText(state, weakSpot.spot));

  let openedTx: string | null = null;
  if (chestIsConnected()) {
    try {
      openedTx = await openRound(id, secretHash);
      state.onChain = true;
    } catch (error) {
      console.error("open_round failed:", error instanceof Error ? error.message : "unknown error");
    }
  }
  return Response.json({ ticket: seal(state), mood: weakSpot.mood, secretHash: secretHash.toString("hex"), openedTx } satisfies OpenedRound);
}
