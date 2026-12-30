import { allow, visitor } from "@/lib/round/limit";
import { problem, type Board } from "@/lib/round/reply";
import { standings } from "@/lib/player/board";
import { allWins } from "@/lib/sui/wins";

/** The leaderboard, counted from the chest's payouts on Sui. */
export async function POST(request: Request) {
  if (!allow(`board:${visitor(request)}`, 40, 10 * 60_000)) return problem("Too many looks at the leaderboard. Try again in a few minutes.", 429);
  try {
    return Response.json({ top: standings(await allWins(), Date.now()) } satisfies Board);
  } catch (error) {
    console.error("reading wins failed:", error instanceof Error ? error.message : "unknown error");
    return problem("Sui didn't send the leaderboard. Try again.", 502);
  }
}
