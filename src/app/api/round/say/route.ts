import { allow, visitor } from "@/lib/round/limit";
import { problem, type SaidLine } from "@/lib/round/reply";
import { returnTicket, seal, spendTicket, TicketError, unseal, type RoundState } from "@/lib/round/seal";
import { askLofi } from "@/lib/yeti/brain";
import { levelOf } from "@/lib/yeti/levels";
import { applyVerdict, cleanLine, outcomeOf } from "@/lib/yeti/rules";
import { isKeepsake } from "@/lib/yeti/keepsakes";
import { weakSpotById } from "@/lib/yeti/secrets";

export async function POST(request: Request) {
  if (!allow(`say:${visitor(request)}`, 80, 10 * 60_000)) return problem("Slow down. Even glaciers are quicker to anger.", 429);

  const body = (await request.json().catch(() => null)) as { ticket?: unknown; line?: unknown; holding?: unknown } | null;
  const line = cleanLine(body?.line);
  if (!line) return problem("Lofi didn't hear anything. Say it again.", 400);

  const holding = isKeepsake(body?.holding) ? body.holding : undefined;

  let state: RoundState;
  try {
    state = unseal(body?.ticket);
  } catch (error) {
    if (error instanceof TicketError) return problem(`${error.message} Start a new round.`, 409, false);
    throw error;
  }
  const level = levelOf(state.level);
  if (outcomeOf(state.score, level) !== "talking") return problem("This round is already over.", 409, false);

  const ticket = body!.ticket as string;
  if (!spendTicket(ticket)) return problem("Lofi already answered that one. Start a new round.", 409, false);

  try {
    const verdict = await askLofi({ weakSpot: weakSpotById(state.weakSpotId), history: state.history, score: state.score, level, known: state.known, line, holding, signal: request.signal });
    const score = applyVerdict(state.score, verdict, level);
    const next: RoundState = { ...state, score, history: [...state.history, { player: line, holding, yeti: verdict.reply }] };
    const outcome = outcomeOf(score, level);
    return Response.json({
      ticket: seal(next),
      line,
      reply: verdict.reply,
      // He only looks beaten once he is.
      face: outcome === "melted" ? "melting" : verdict.face === "melting" ? "touched" : verdict.face,
      warmth: score.warmth,
      outcome,
    } satisfies SaidLine);
  } catch (error) {
    returnTicket(ticket);
    console.error("Lofi could not answer:", error instanceof Error ? error.message : "unknown error");
    return problem("Lofi lost his train of thought. Your time is paused, so say that again.", 502);
  }
}
