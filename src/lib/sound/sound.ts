/** Every sound effect is made here from noise and tones. No audio files. */
let ctx: AudioContext | null = null;
let out: GainNode | null = null;
let muted = false;

/** Must be called from a tap or key press, or browsers keep audio off. */
export function wakeSound(): void {
  if (!ctx) {
    ctx = new AudioContext();
    out = ctx.createGain();
    out.gain.value = muted ? 0 : 1;
    out.connect(ctx.destination);
  }
  void ctx.resume();
}

/** The shared output, once a tap has woken it. */
export const output = () => (ctx && out ? { ctx, out } : null);

export const isMuted = () => muted;

export function setMuted(next: boolean): void {
  muted = next;
  if (ctx && out) out.gain.setTargetAtTime(next ? 0 : 1, ctx.currentTime, 0.02);
}

function noise(at: number, length: number, o: { freq: number; q: number; gain: number; type?: BiquadFilterType }): void {
  if (!ctx || !out) return;
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * length), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3;
  const src = new AudioBufferSourceNode(ctx, { buffer });
  const filter = new BiquadFilterNode(ctx, { type: o.type ?? "bandpass", frequency: o.freq, Q: o.q });
  src.connect(filter).connect(new GainNode(ctx, { gain: o.gain })).connect(out);
  src.start(at);
}

function tone(at: number, length: number, o: { from: number; to: number; gain: number; type?: OscillatorType }): void {
  if (!ctx || !out) return;
  const osc = new OscillatorNode(ctx, { type: o.type ?? "sine", frequency: o.from });
  const gain = new GainNode(ctx, { gain: 0 });
  osc.frequency.exponentialRampToValueAtTime(o.to, at + length);
  gain.gain.setValueAtTime(o.gain, at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  osc.connect(gain).connect(out);
  osc.start(at);
  osc.stop(at + length);
}

export const sounds = {
  knock() {
    if (!ctx) return;
    for (const d of [0, 0.17, 0.36]) {
      tone(ctx.currentTime + d, 0.12, { from: 210, to: 90, gain: 0.5 });
      noise(ctx.currentTime + d, 0.05, { freq: 1500, q: 1, gain: 0.35 });
    }
  },
  /** Louder and busier the more the ice gave way. */
  crack(strength: number) {
    if (!ctx) return;
    const snaps = 2 + Math.round(strength * 7);
    for (let i = 0; i < snaps; i++) {
      noise(ctx.currentTime + i * 0.035 + Math.random() * 0.05, 0.05 + Math.random() * 0.06, { freq: 1800 + Math.random() * 3600, q: 3, gain: 0.4 + strength * 0.5 });
    }
    tone(ctx.currentTime, 0.28, { from: 130, to: 48, gain: 0.25 + strength * 0.3 });
  },
  step(loud: number) {
    if (!ctx) return;
    noise(ctx.currentTime, 0.07, { freq: 900 + Math.random() * 500, q: 0.8, gain: loud * 0.4 });
  },
  hop() {
    if (!ctx) return;
    tone(ctx.currentTime, 0.16, { from: 260, to: 560, gain: 0.13, type: "triangle" });
  },
  pick() {
    if (!ctx) return;
    [523, 659, 784, 1047].forEach((f, i) => tone(ctx!.currentTime + i * 0.06, 0.24, { from: f, to: f * 1.003, gain: 0.14, type: "triangle" }));
  },
  thud(loud: number) {
    if (!ctx) return;
    tone(ctx.currentTime, 0.25 + loud * 0.35, { from: 120, to: 32, gain: 0.25 + loud * 0.6 });
    noise(ctx.currentTime, 0.18 + loud * 0.3, { freq: 420, q: 0.6, gain: 0.25 + loud * 0.5 });
  },
  ouch() {
    if (!ctx) return;
    tone(ctx.currentTime, 0.42, { from: 760, to: 150, gain: 0.2, type: "triangle" });
    noise(ctx.currentTime, 0.2, { freq: 700, q: 0.7, gain: 0.6 });
  },
  shout() {
    if (!ctx) return;
    for (let i = 0; i < 4; i++) tone(ctx.currentTime + i * 0.17, 0.3, { from: 300 + i * 60, to: 520 + i * 90, gain: 0.07 });
  },
  chime() {
    if (!ctx) return;
    for (let i = 0; i < 6; i++) tone(ctx.currentTime + i * 0.09, 0.4, { from: 2400 - i * 190, to: 2300 - i * 190, gain: 0.05, type: "triangle" });
  },
  grumble() {
    if (!ctx) return;
    tone(ctx.currentTime, 0.95, { from: 58, to: 112, gain: 0.22, type: "sawtooth" });
  },
  breathIn() {
    if (!ctx) return;
    noise(ctx.currentTime, 0.6, { freq: 1500, q: 1.4, gain: 0.3 });
  },
  gust() {
    if (!ctx) return;
    for (let i = 0; i < 4; i++) noise(ctx.currentTime + i * 0.45, 1.1, { freq: 480 + Math.random() * 420, q: 0.9, gain: 0.55 });
  },
  coins() {
    if (!ctx) return;
    for (let i = 0; i < 22; i++) tone(ctx.currentTime + 0.3 + i * 0.07 + Math.random() * 0.04, 0.22, { from: 1900 + Math.random() * 1500, to: 1900 + Math.random() * 1500, gain: 0.06, type: "triangle" });
  },
  freeze() {
    if (!ctx) return;
    noise(ctx.currentTime, 0.9, { freq: 6200, q: 6, gain: 0.35 });
    tone(ctx.currentTime, 0.7, { from: 880, to: 1320, gain: 0.05, type: "triangle" });
  },
  shatter() {
    if (!ctx) return;
    noise(ctx.currentTime, 0.5, { freq: 900, q: 0.5, gain: 0.9 });
    tone(ctx.currentTime, 0.6, { from: 110, to: 35, gain: 0.7 });
    for (let i = 0; i < 26; i++) {
      const pitch = 1600 + Math.random() * 4200;
      tone(ctx.currentTime + 0.08 + Math.random() ** 1.6 * 1.7, 0.12 + Math.random() * 0.2, { from: pitch, to: pitch * 0.96, gain: 0.09, type: "triangle" });
    }
  },
};

/** Plays speech and reports how open his mouth should be, from 0 to 1. */
export async function speak(audio: ArrayBuffer, jaw: (open: number) => void, signal: AbortSignal): Promise<void> {
  if (!ctx || !out) return;
  const buffer = await ctx.decodeAudioData(audio);
  if (signal.aborted) return;
  const src = new AudioBufferSourceNode(ctx, { buffer });
  const meter = new AnalyserNode(ctx, { fftSize: 512 });
  src.connect(meter).connect(out);
  const wave = new Uint8Array(meter.fftSize);
  let frame = 0;
  await new Promise<void>((resolve) => {
    const watch = () => {
      meter.getByteTimeDomainData(wave);
      let sum = 0;
      for (const v of wave) sum += ((v - 128) / 128) ** 2;
      jaw(Math.min(1, Math.sqrt(sum / wave.length) * 5));
      frame = requestAnimationFrame(watch);
    };
    src.onended = () => resolve();
    signal.addEventListener("abort", () => { src.stop(); resolve(); }, { once: true });
    src.start();
    watch();
  });
  cancelAnimationFrame(frame);
  jaw(0);
}

/** No voice available: move his mouth for about as long as the line takes to say. */
export async function mime(text: string, jaw: (open: number) => void, signal: AbortSignal): Promise<void> {
  const until = performance.now() + Math.min(4500, 500 + text.length * 48);
  while (performance.now() < until && !signal.aborted) {
    jaw(0.15 + Math.random() * 0.75);
    await new Promise((r) => setTimeout(r, 95));
  }
  jaw(0);
}
