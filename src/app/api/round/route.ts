import { randomBytes } from "node:crypto";
import { isValidSuiAddress } from "@mysten/sui/utils";
import { allow, visitor } from "@/lib/round/limit";
import { problem, type OpenedRound } from "@/lib/round/reply";
import { seal, secretText, sha256, type RoundState } from "@/lib/round/seal";
import { chestIsConnected, openRound } from "@/lib/sui/chest";
import { winsOf } from "@/lib/sui/wins";
import { isOpen, levelOf } from "@/lib/yeti/levels";
import { newScore } from "@/lib/yeti/rules";
import { pickWeakSpot } from "@/lib/yeti/secrets";

export async function POST(request: Request) {
  if (!allow(`open:${visitor(request)}`, 12, 10 * 60_000)) {
    return problem("Lofi needs a breather from you. Try again in a few minutes.", 429);
  }
  const body = (await request.json().catch(() => null)) as { level?: unknown; address?: unknown } | null;
  const level = levelOf(body?.level);
  if (level.wins > 0) {
    if (typeof body?.address !== "string" || !isValidSuiAddress(body.address)) return problem("Connect a wallet to climb higher than level 1.", 403);
    try {
      if (!isOpen(level, (await winsOf(body.address)).length)) {
        return problem(`${level.name} isn't open yet. If you've just won, give Sui a few seconds and try again.`, 403);
      }
    } catch (error) {
      console.error("reading wins failed:", error instanceof Error ? error.message : "unknown error");
      return problem("Sui didn't send your wins. Try again, or play level 1.", 502);
    }
  }
  const weakSpot = pickWeakSpot();
  const id = randomBytes(16);
  const state: RoundState = {
    roundId: id.toString("hex"),
    weakSpotId: weakSpot.id,
    salt: randomBytes(16).toString("hex"),
    openedAt: Date.now(),
    ...(level.id > 1 && { level: level.id }),
    score: newScore(level),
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
