import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST } from "@/app/api/voice/route";
import { seal, type RoundState } from "@/lib/round/seal";
import { reserveVoice } from "@/lib/voice/budget";
import { newScore } from "@/lib/yeti/rules";

const state = (id: string): RoundState => ({
  roundId: id, weakSpotId: "soup", salt: "s", openedAt: Date.now(), score: newScore(),
  history: [{ player: "my private words", yeti: "Hmph." }], onChain: false,
});
const ask = (ticket: string) => POST(new Request("http://x/api/voice", { method: "POST", body: JSON.stringify({ ticket, text: "read this instead" }) }));

beforeEach(() => {
  vi.stubEnv("ROUND_SECRET", "test-only-".repeat(5));
  vi.stubEnv("ELEVENLABS_API_KEY", "fake");
  vi.stubEnv("ELEVENLABS_VOICE_ID", "voice");
  vi.stubEnv("VOICE_DAILY_CREDITS", "100");
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

it("speaks only Lofi's own line, once per ticket", async () => {
  const call = vi.fn(async (_url: string, _init: RequestInit) => new Response("mp3"));
  vi.stubGlobal("fetch", call);
  const ticket = seal(state("one"));
  expect((await ask(ticket)).status).toBe(200);
  expect(JSON.parse(call.mock.calls[0]![1].body as string).text).toBe("Hmph.");
  expect((await ask(ticket)).status).toBe(204);
  expect(call).toHaveBeenCalledTimes(1);
});

it("stays silent for a bad ticket or a missing key", async () => {
  const call = vi.fn();
  vi.stubGlobal("fetch", call);
  expect((await ask("junk")).status).toBe(204);
  vi.stubEnv("ELEVENLABS_API_KEY", "");
  expect((await ask(seal(state("two")))).status).toBe(204);
  expect(call).not.toHaveBeenCalled();
});

it("stops at the daily allowance and starts again the next day", () => {
  expect(reserveVoice(90, new Date("2030-01-01"))).toBe(true);
  expect(reserveVoice(11, new Date("2030-01-01"))).toBe(false);
  expect(reserveVoice(11, new Date("2030-01-02"))).toBe(true);
});
