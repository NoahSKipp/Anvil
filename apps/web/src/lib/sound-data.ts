/** Everything the app plays itself: one channel at this rate, small enough to hand to the phone as a file. */
export const SOUND_RATE = 32_000;
/** Longest piece that is kept of somebody's own file. */
export const MAX_SECONDS = 10;
export const MAX_FILE_MB = 10;
/** Longer recordings take too much memory to open on a phone. */
export const MAX_FILE_MINUTES = 6;

interface Tone {
  at: number;
  hz: number;
  /** Seconds until the tone is all but gone */
  ring: number;
  loud: number;
  /** Held at full strength instead of fading */
  held?: boolean;
  /** Overtones as [multiple, strength] */
  over?: [number, number][];
}

const BELL: [number, number][] = [[2.0, 0.5], [2.76, 0.35], [5.4, 0.15]];

export const BUILT_IN: { id: string; name: string; tones: Tone[] }[] = [
  { id: "chime", name: "Chime", tones: [659.25, 880, 1046.5].map((hz, i) => ({ at: i * 0.14, hz, ring: 0.35, loud: 0.8 })) },
  { id: "bell", name: "Bell", tones: [{ at: 0, hz: 880, ring: 1.8, loud: 0.5, over: BELL }] },
  { id: "round", name: "Boxing bell", tones: [0, 0.32, 0.64].map((at) => ({ at, hz: 620, ring: 1.1, loud: 0.4, over: BELL })) },
  { id: "beeps", name: "Beeps", tones: [0, 0.22, 0.44].map((at) => ({ at, hz: 1400, ring: 0.12, loud: 0.5, held: true })) },
  { id: "soft", name: "Soft", tones: [{ at: 0, hz: 392, ring: 1.2, loud: 0.6 }, { at: 0.28, hz: 523.25, ring: 1.4, loud: 0.6 }] },
];

/** Draws a built-in sound. */
export function makeSound(tones: Tone[]): Float32Array {
  const end = Math.max(...tones.map((t) => t.at + t.ring));
  const out = new Float32Array(Math.ceil((end + 0.05) * SOUND_RATE));
  for (const t of tones) {
    const first = Math.round(t.at * SOUND_RATE);
    const count = Math.round(t.ring * SOUND_RATE);
    for (let i = 0; i < count; i++) {
      const s = i / SOUND_RATE;
      const rise = Math.min(1, s / 0.006);
      const fall = t.held ? Math.min(1, (t.ring - s) / 0.01) : Math.exp((-6.5 * s) / t.ring);
      let wave = Math.sin(2 * Math.PI * t.hz * s);
      for (const [times, strength] of t.over ?? []) wave += strength * Math.sin(2 * Math.PI * t.hz * times * s);
      out[first + i] += wave * rise * fall * t.loud;
    }
  }
  return out.map((v) => Math.max(-1, Math.min(1, v)));
}

/** The piece of a recording that is kept, without a click at either end. */
export function cutSound(all: Float32Array, startSeconds: number, seconds = MAX_SECONDS): Float32Array {
  const length = Math.min(all.length, Math.round(seconds * SOUND_RATE));
  const first = Math.max(0, Math.min(all.length - length, Math.round(startSeconds * SOUND_RATE)));
  const piece = all.slice(first, first + length);
  const fadeIn = first > 0 ? Math.min(length, 0.02 * SOUND_RATE) : 0;
  const fadeOut = first + length < all.length ? Math.min(length, 0.4 * SOUND_RATE) : 0;
  for (let i = 0; i < fadeIn; i++) piece[i] *= i / fadeIn;
  for (let i = 0; i < fadeOut; i++) piece[length - 1 - i] *= i / fadeOut;
  return piece;
}

/** Loudness in equal steps from start to end, 0 to 1, to draw the recording. */
export function loudness(all: Float32Array, steps: number): number[] {
  const size = all.length / steps;
  const peaks = Array.from({ length: steps }, (_, i) => {
    let top = 0;
    for (let j = Math.floor(i * size); j < (i + 1) * size && j < all.length; j += 8) top = Math.max(top, Math.abs(all[j]));
    return top;
  });
  const highest = Math.max(...peaks, 0.0001);
  return peaks.map((p) => p / highest);
}

/** A WAV file, which Android and iPhone both play as a notification sound. */
export function wavFile(samples: Float32Array): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(44 + samples.length * 2);
  const view = new DataView(bytes.buffer);
  const text = (at: number, s: string) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, SOUND_RATE, true);
  view.setUint32(28, SOUND_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((v, i) => view.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, v)) * 32767), true));
  return bytes;
}
