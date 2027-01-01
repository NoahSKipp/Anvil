import { nativeHaptic } from "./haptics";

let audioCtx: AudioContext | null = null;

export function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === "suspended") {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

/** The buzz when a rest is over; the sound comes from rest-sound.ts. */
export function alertRestOver(): void {
  if (!nativeHaptic("rest") && typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    try {
      navigator.vibrate([180, 80, 180]);
    } catch {
      // ignore unsupported vibration
    }
  }
}
