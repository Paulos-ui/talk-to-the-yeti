/** The browser's own speech recognition, where it exists (Chrome, Edge, Safari). */
interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type Maker = new () => Recognition;

function maker(): Maker | undefined {
  if (typeof window === "undefined") return undefined;
  const w = window as unknown as { SpeechRecognition?: Maker; webkitSpeechRecognition?: Maker };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

export const canListen = () => maker() !== undefined;

export function listen(on: { words: (text: string) => void; done: (text: string) => void; trouble: (message: string) => void }): { stop: () => void; cancel: () => void } {
  const ear = new (maker()!)();
  let heard = "";
  let cancelled = false;
  let failed = false;
  ear.lang = navigator.language || "en-US";
  ear.interimResults = true;
  ear.continuous = true;
  ear.onresult = (e) => {
    heard = Array.from(e.results, (r) => r[0]?.transcript ?? "").join(" ").trim();
    if (!cancelled) on.words(heard);
  };
  ear.onerror = (e) => {
    if (cancelled || e.error === "aborted") return;
    failed = true;
    on.trouble(
      e.error === "not-allowed" || e.error === "service-not-allowed"
        ? "Your browser is blocking the microphone. Allow it in the address bar, or type instead."
        : e.error === "no-speech"
          ? "Lofi didn't hear anything. Try again a little louder, or type instead."
          : "The microphone stopped working. You can type instead.",
    );
  };
  ear.onend = () => {
    if (!cancelled) on.done(failed ? "" : heard);
  };
  ear.start();
  return {
    stop: () => ear.stop(),
    cancel: () => {
      cancelled = true;
      ear.abort();
    },
  };
}
