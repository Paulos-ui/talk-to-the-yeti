import { isValidSuiAddress, normalizeSuiAddress } from "@mysten/sui/utils";
import { problem, type EndedRound } from "@/lib/round/reply";
import { returnTicket, secretText, sha256, spendTicket, TicketError, transcriptOf, unseal, type RoundState } from "@/lib/round/seal";
import { settleFrozen, settleMelted } from "@/lib/sui/chest";
import { levelOf } from "@/lib/yeti/levels";
import { outcomeOf } from "@/lib/yeti/rules";
import { weakSpotById } from "@/lib/yeti/secrets";

/** Ends a round, reveals the weak spot, and settles it on Sui. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { ticket?: unknown; winner?: unknown } | null;
  let state: RoundState;
  try {
    state = unseal(body?.ticket);
  } catch (error) {
    if (error instanceof TicketError) return problem(error.message, 409, false);
    throw error;
  }

  // Running out of time counts as staying frozen.
  const melted = outcomeOf(state.score, levelOf(state.level)) === "melted";
  const winner = typeof body?.winner === "string" ? body.winner.trim() : "";
  if (melted && state.onChain && !isValidSuiAddress(winner)) {
    return problem("That isn't a Sui address. It should start with 0x and have 64 characters after it.", 400);
  }

  const ticket = body!.ticket as string;
  if (!spendTicket(ticket)) return problem("This round is already settled.", 409, false);

  const { spot } = weakSpotById(state.weakSpotId);
  let settledTx: string | null = null;
  if (state.onChain) {
    const proof = {
      roundId: Buffer.from(state.roundId, "hex"),
      secret: Buffer.from(secretText(state, spot), "utf8"),
      transcriptHash: sha256(transcriptOf(state)),
    };
    try {
      settledTx = melted ? await settleMelted({ ...proof, winner: normalizeSuiAddress(winner) }) : await settleFrozen(proof);
    } catch (error) {
      console.error("settling failed:", error instanceof Error ? error.message : "unknown error");
      if (melted) {
        returnTicket(ticket);
        return problem("Sui didn't accept the payout. Nothing was sent, so you can try again.", 502);
      }
    }
  }
  return Response.json({ outcome: melted ? "melted" : "frozen", spot, salt: state.salt, settledTx } satisfies EndedRound);
}
