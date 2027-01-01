import { describe, expect, it } from "vitest";
import { BUILT_IN, MAX_SECONDS, SOUND_RATE, cutSound, loudness, makeSound, wavFile } from "./sound-data";

describe("rest timer sounds", () => {
  it("keeps at most ten seconds, from where the user wants", () => {
    const all = new Float32Array(SOUND_RATE * 30).map((_, i) => i / (SOUND_RATE * 30));
    const piece = cutSound(all, 12);
    expect(piece.length).toBe(SOUND_RATE * MAX_SECONDS);
    expect(piece[SOUND_RATE]).toBeCloseTo(13 / 30, 4);
    expect(piece[0]).toBe(0);
    expect(piece[piece.length - 1]).toBe(0);
    // Too late a start still gives the full length
    expect(cutSound(all, 29).length).toBe(SOUND_RATE * MAX_SECONDS);
  });
  it("leaves a short sound alone", () => {
    const short = new Float32Array(SOUND_RATE).fill(0.5);
    expect([...cutSound(short, 0)]).toEqual([...short]);
  });
  it("makes built-in sounds that are short and never too loud", () => {
    for (const s of BUILT_IN) {
      const made = makeSound(s.tones);
      expect(made.length / SOUND_RATE).toBeLessThan(3);
      expect(Math.max(...loudness(made, 10))).toBe(1);
      expect(made.every((v) => Math.abs(v) <= 1)).toBe(true);
    }
  });
  it("writes a proper WAV file", () => {
    const file = wavFile(new Float32Array([0, 1, -1]));
    const view = new DataView(file.buffer);
    expect(String.fromCharCode(...file.slice(0, 4), ...file.slice(8, 12))).toBe("RIFFWAVE");
    expect([view.getUint32(24, true), view.getUint32(40, true), view.getInt16(46, true), view.getInt16(48, true)]).toEqual([SOUND_RATE, 6, 32767, -32767]);
  });
});
