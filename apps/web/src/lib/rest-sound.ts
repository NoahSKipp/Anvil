import { create } from "zustand";
import { getAudioContext } from "./audio";
import { get, put } from "./offline/device-store";
import { isNativeApp, isNativeIos } from "./platform";
import { BUILT_IN, MAX_FILE_MB, MAX_FILE_MINUTES, SOUND_RATE, makeSound, wavFile } from "./sound-data";
import { WorkoutNotification } from "./workout-notification";
import { useAuthStore } from "../stores/auth-store";

const KEY = "anvil_rest_sound";
const STORED = "device|rest-sound";

interface RestSound {
  /** One of the built-in ids, or "own-…" */
  id: string;
  /** Name of the own sound, kept while a built-in one is chosen */
  own: { id: string; name: string } | null;
}

function load(): RestSound {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as RestSound | null;
    if (saved && typeof saved.id === "string") return { id: saved.id, own: saved.own ?? null };
  } catch {
    // start with the usual one
  }
  return { id: "chime", own: null };
}

/** Which sound this device plays when a rest is over. */
export const useRestSound = create<RestSound>(load);
useRestSound.subscribe((s) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // only for this visit then
  }
});

export const restSoundName = (s: RestSound) => (s.own?.id === s.id ? s.own.name : BUILT_IN.find((b) => b.id === s.id)?.name) ?? "Chime";

const ready = new Map<string, Float32Array>();

async function samplesFor(id: string): Promise<Float32Array> {
  const have = ready.get(id);
  if (have) return have;
  let samples: Float32Array | undefined;
  if (id.startsWith("own-")) {
    const saved = await get<{ id: string; samples: Float32Array }>("answers", STORED).catch(() => undefined);
    if (saved?.id === id) samples = saved.samples;
  }
  samples ??= makeSound((BUILT_IN.find((b) => b.id === id) ?? BUILT_IN[0]).tones);
  ready.set(id, samples);
  return samples;
}

let playing: AudioBufferSourceNode | null = null;

export function stopSound(): void {
  try {
    playing?.stop();
  } catch {
    // already over
  }
  playing = null;
}

/** Plays samples at once and ends whatever was still playing. */
export function playSamples(samples: Float32Array, onEnd?: () => void): void {
  stopSound();
  const ctx = getAudioContext();
  if (!ctx || samples.length === 0) return onEnd?.();
  const buffer = ctx.createBuffer(1, samples.length, SOUND_RATE);
  buffer.getChannelData(0).set(samples);
  const source = ctx.createBufferSource();
  const gain = ctx.createGain();
  gain.gain.value = 0.5;
  source.buffer = buffer;
  source.connect(gain).connect(ctx.destination);
  source.onended = () => {
    if (playing === source) playing = null;
    onEnd?.();
  };
  playing = source;
  source.start();
}

export async function playRestSound(id = useRestSound.getState().id): Promise<void> {
  try {
    playSamples(await samplesFor(id));
  } catch {
    // no sound on this device
  }
}

export function chooseSound(id: string): void {
  useRestSound.setState({ id });
}

/** Keeps a piece of somebody's own file on this device and chooses it. */
export async function saveOwnSound(name: string, samples: Float32Array): Promise<void> {
  const id = `own-${Date.now()}`;
  await put("answers", STORED, { id, samples });
  ready.set(id, samples);
  useRestSound.setState({ id, own: { id, name } });
}

const minutes = (file: Blob) =>
  new Promise<number>((resolve) => {
    const url = URL.createObjectURL(file);
    const probe = new Audio();
    const done = (n: number) => {
      URL.revokeObjectURL(url);
      resolve(n);
    };
    probe.preload = "metadata";
    probe.onloadedmetadata = () => done(probe.duration / 60);
    // The real opening says whether the file is any good
    probe.onerror = () => done(0);
    setTimeout(() => done(0), 4000);
    probe.src = url;
  });

/** Opens an audio file. The errors are written for the user. */
export async function readSound(file: Blob): Promise<Float32Array> {
  if (file.size > MAX_FILE_MB * 1024 * 1024) throw new Error(`This file is too large. Choose one up to ${MAX_FILE_MB} MB.`);
  const long = await minutes(file);
  if (Number.isFinite(long) && long > MAX_FILE_MINUTES) throw new Error(`This file is too long. Choose one up to ${MAX_FILE_MINUTES} minutes.`);
  let opened: AudioBuffer;
  try {
    opened = await new OfflineAudioContext(1, 1, SOUND_RATE).decodeAudioData(await file.arrayBuffer());
  } catch {
    throw new Error("This file can't be played. Try an MP3, M4A or WAV.");
  }
  const out = new Float32Array(opened.length);
  for (let c = 0; c < opened.numberOfChannels; c++) {
    const channel = opened.getChannelData(c);
    for (let i = 0; i < out.length; i++) out[i] += channel[i] / opened.numberOfChannels;
  }
  if (!out.some((v) => Math.abs(v) > 0.001)) throw new Error("This file has no sound in it.");
  return out;
}

/** Only Android lets apps offer the phone's own sounds. */
export const HAS_PHONE_SOUNDS = isNativeApp() && !isNativeIos();

/** Opens the phone's list of sounds. Null when the user goes back. */
export async function pickPhoneSound(): Promise<{ name: string; file: Blob } | null> {
  const picked = await WorkoutNotification.pickPhoneSound();
  if (!picked.data) return null;
  const bytes = Uint8Array.from(atob(picked.data), (c) => c.charCodeAt(0));
  return { name: picked.name || "Phone sound", file: new Blob([bytes]) };
}

const toBase64 = (bytes: Uint8Array) => {
  let text = "";
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
};

/** Hands the sound to the phone, which plays it while the app is closed or the screen is off. */
export function initPhoneRestSound(): () => void {
  if (!isNativeApp()) return () => {};
  let sent = "";
  const send = async () => {
    const on = useAuthStore.getState().user?.rest_timer_sound ?? true;
    const id = on ? useRestSound.getState().id : "silent";
    if (id === sent) return;
    sent = id;
    try {
      await WorkoutNotification.setRestSound({ id, data: on ? toBase64(wavFile(await samplesFor(id))) : "" });
    } catch {
      // the phone keeps its usual sound
    }
  };
  void send();
  const stops = [useRestSound.subscribe(() => void send()), useAuthStore.subscribe(() => void send())];
  return () => stops.forEach((stop) => stop());
}
