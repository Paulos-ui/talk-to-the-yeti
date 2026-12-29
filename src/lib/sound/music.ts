import { output } from "./sound";

/** A slow lo-fi beat, played by code. Four bars, round and round. */
const BEAT = 60 / 78;
const CHORDS = [
  [174.6, 220, 261.6, 329.6],
  [164.8, 207.7, 246.9, 293.7],
  [146.8, 174.6, 220, 261.6],
  [130.8, 164.8, 196, 246.9],
];
const TUNE = [659, 0, 587, 523, 0, 440, 0, 494, 523, 0, 0, 440, 392, 0, 440, 0];

export function playMusic(): { soften: (on: boolean) => void; stop: () => void } {
  const sound = output();
  if (!sound) return { soften: () => {}, stop: () => {} };
  const { ctx, out } = sound;
  const bus = new GainNode(ctx, { gain: 0 });
  const warm = new BiquadFilterNode(ctx, { type: "lowpass", frequency: 2100, Q: 0.4 });
  warm.connect(bus).connect(out);
  bus.gain.setTargetAtTime(0.5, ctx.currentTime, 0.8);

  const hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = hiss.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

  const note = (at: number, freq: number, length: number, gain: number, type: OscillatorType = "triangle") => {
    const osc = new OscillatorNode(ctx, { type, frequency: freq, detune: Math.sin(at * 2.3) * 9 });
    const env = new GainNode(ctx, { gain: 0 });
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(gain, at + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, at + length);
    osc.connect(env).connect(warm);
    osc.start(at);
    osc.stop(at + length);
  };
  const hit = (at: number, freq: number, length: number, gain: number) => {
    const src = new AudioBufferSourceNode(ctx, { buffer: hiss });
    const env = new GainNode(ctx, { gain });
    env.gain.setValueAtTime(gain, at);
    env.gain.exponentialRampToValueAtTime(0.0001, at + length);
    src.connect(new BiquadFilterNode(ctx, { type: "bandpass", frequency: freq, Q: 0.8 })).connect(env).connect(warm);
    src.start(at, Math.random() * 0.4, length);
  };
  const kick = (at: number) => {
    const osc = new OscillatorNode(ctx, { frequency: 120 });
    const env = new GainNode(ctx, { gain: 0.55 });
    osc.frequency.setValueAtTime(120, at);
    osc.frequency.exponentialRampToValueAtTime(42, at + 0.12);
    env.gain.setValueAtTime(0.55, at);
    env.gain.exponentialRampToValueAtTime(0.0001, at + 0.3);
    osc.connect(env).connect(warm);
    osc.start(at);
    osc.stop(at + 0.3);
  };

  let half = 0;
  let next = ctx.currentTime + 0.1;
  const timer = setInterval(() => {
    // A hidden tab falls behind: skip ahead instead of playing it all at once.
    if (next < ctx.currentTime) next = ctx.currentTime + 0.05;
    while (next < ctx.currentTime + 0.3) {
      const step = half % 8;
      const bar = Math.floor(half / 8) % 4;
      const at = next + (half % 2 ? BEAT * 0.09 : 0);
      if (step === 0) {
        CHORDS[bar]!.forEach((f, i) => note(at + i * 0.025, f, BEAT * 3.6, 0.075));
        note(at, CHORDS[bar]![0]! / 2, BEAT * 1.8, 0.2, "sine");
      }
      if (step === 5) note(at, CHORDS[bar]![0]! / 2, BEAT, 0.14, "sine");
      if (step === 0 || step === 5) kick(at);
      if (step === 2 || step === 6) hit(at, 1700, 0.16, 0.3);
      hit(at, 6500, 0.05, half % 2 ? 0.05 : 0.09);
      const tune = TUNE[Math.floor(half / 2) % TUNE.length]!;
      if (half % 2 === 0 && tune && Math.floor(half / 32) % 2) note(at, tune, BEAT * 1.3, 0.05, "sine");
      half++;
      next += BEAT / 2;
    }
  }, 90);

  return {
    soften: (on) => bus.gain.setTargetAtTime(on ? 0.14 : 0.5, ctx.currentTime, 0.18),
    stop: () => {
      clearInterval(timer);
      bus.gain.setTargetAtTime(0, ctx.currentTime, 0.3);
      setTimeout(() => bus.disconnect(), 2000);
    },
  };
}
