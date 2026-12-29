/** The voice built into the player's own browser. Free, and it needs no key. */
export interface VoiceLike { name: string; lang: string; localService: boolean }

/** Deep voices that ship with Windows, Mac and Android, best first. */
const DEEP = ["david", "daniel", "guy", "mark", "ryan", "christopher", "fred", "alex", "rishi", "uk english male"];

export function pickVoice<T extends VoiceLike>(voices: readonly T[]): T | undefined {
  const english = voices.filter((v) => /^en\b/i.test(v.lang));
  for (const name of DEEP) {
    const match = english.filter((v) => new RegExp(`\\b${name}\\b`, "i").test(v.name));
    const found = match.find((v) => v.localService) ?? match[0];
    if (found) return found;
  }
  return english.find((v) => v.localService) ?? english[0];
}

export const canSpeak = () => typeof window !== "undefined" && "speechSynthesis" in window;

/** Browsers load their voices late, so ask early. */
export function warmVoices(): void {
  if (canSpeak()) speechSynthesis.getVoices();
}

/** Says a line slow and low. Resolves to false if the browser never started talking. */
export function sayAloud(text: string, jaw: (open: number) => void, signal: AbortSignal): Promise<boolean> {
  if (!canSpeak()) return Promise.resolve(false);
  const voice = pickVoice(speechSynthesis.getVoices());
  if (!voice) return Promise.resolve(false);
  return new Promise((resolve) => {
    const line = new SpeechSynthesisUtterance(text);
    line.voice = voice;
    line.lang = voice.lang;
    line.pitch = 0.35;
    line.rate = 0.92;
    let began = false;
    let over = false;
    let target = 0;
    const mouth = setInterval(() => { if (began) jaw((target = target > 0.4 ? 0.12 : 0.45 + Math.random() * 0.55)); }, 105);
    const end = (spoke: boolean) => {
      if (over) return;
      over = true;
      clearInterval(mouth);
      clearTimeout(silent);
      clearTimeout(stuck);
      jaw(0);
      resolve(spoke);
    };
    // Some browsers have the feature but never make a sound, and some never say they finished.
    const silent = setTimeout(() => { if (!began) { speechSynthesis.cancel(); end(false); } }, 1800);
    const stuck = setTimeout(() => { speechSynthesis.cancel(); end(began); }, 4000 + text.length * 130);
    line.onstart = () => { began = true; };
    line.onend = () => end(true);
    line.onerror = () => end(began);
    signal.addEventListener("abort", () => { speechSynthesis.cancel(); end(true); }, { once: true });
    speechSynthesis.cancel();
    speechSynthesis.speak(line);
  });
}
