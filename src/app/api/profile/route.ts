import { isValidSuiAddress } from "@mysten/sui/utils";
import { allow, visitor } from "@/lib/round/limit";
import { problem, type PlayerWins } from "@/lib/round/reply";
import { winsOf } from "@/lib/sui/wins";

/** A player's paid wins, read from Sui. We keep no accounts. */
export async function POST(request: Request) {
  if (!allow(`profile:${visitor(request)}`, 40, 10 * 60_000)) return problem("Too many looks at the record book. Try again in a few minutes.", 429);
  const body = (await request.json().catch(() => null)) as { address?: unknown } | null;
  if (typeof body?.address !== "string" || !isValidSuiAddress(body.address)) return problem("That isn't a Sui address.", 400);
  try {
    return Response.json({ wins: await winsOf(body.address) } satisfies PlayerWins);
  } catch (error) {
    console.error("reading wins failed:", error instanceof Error ? error.message : "unknown error");
    return problem("Sui didn't answer.", 502);
  }
}
