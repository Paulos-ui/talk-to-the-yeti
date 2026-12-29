import { unseal, spendTicket, type RoundState } from "@/lib/round/seal";
import { reserveVoice } from "@/lib/voice/budget";

/**
 * Speaks Lofi's latest line. It takes a round ticket, never text, so it can't
 * be used to read out anything he didn't say. 204 means "stay silent".
 */
export async function POST(request: Request) {
  const { ELEVENLABS_API_KEY: key, ELEVENLABS_VOICE_ID: voice } = process.env;
  const silent = () => new Response(null, { status: 204 });
  if (!key || !voice) return silent();

  const body = (await request.json().catch(() => null)) as { ticket?: unknown } | null;
  let state: RoundState;
  try {
    state = unseal(body?.ticket);
  } catch {
    return silent();
  }
  const text = state.history.at(-1)?.yeti;
  if (!text || !spendTicket(`voice:${body!.ticket as string}`) || !reserveVoice(text.length)) return silent();

  try {
    const spoken = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice)}/stream?output_format=mp3_44100_64`, {
      method: "POST",
      headers: { "xi-api-key": key, "content-type": "application/json" },
      body: JSON.stringify({ text, model_id: "eleven_flash_v2_5" }),
      signal: AbortSignal.timeout(12_000),
    });
    if (!spoken.ok || !spoken.body) {
      console.error("voice failed with status", spoken.status);
      return silent();
    }
    return new Response(spoken.body, { headers: { "content-type": "audio/mpeg", "cache-control": "no-store" } });
  } catch (error) {
    console.error("voice failed:", error instanceof Error ? error.message : "unknown error");
    return silent();
  }
}
