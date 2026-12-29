/**
 * Keeps live speech inside a daily allowance. Counted per server instance, so
 * the credit limit set on the ElevenLabs key itself is the real ceiling.
 */
let day = "";
let spent = 0;

export function reserveVoice(characters: number, now = new Date()): boolean {
  const limit = Number(process.env.VOICE_DAILY_CREDITS ?? 2500);
  const today = now.toISOString().slice(0, 10);
  if (today !== day) {
    day = today;
    spent = 0;
  }
  if (!Number.isFinite(limit) || spent + characters > limit) return false;
  spent += characters;
  return true;
}
