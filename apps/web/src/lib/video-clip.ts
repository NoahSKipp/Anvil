/** Makes a phone video small enough for a post. Drawing it anew also leaves out where it was filmed. */
import { cutTransform, type CropRect, type Layout } from "./crop";

export interface Clip {
  blob: Blob;
  poster: string;
  seconds: number;
  width: number;
  height: number;
}

const BITS = 2_500_000;
const KINDS = ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4;codecs=avc1.42E01E", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];

const recorderKind = () => (typeof MediaRecorder === "undefined" ? null : (KINDS.find((k) => MediaRecorder.isTypeSupported(k)) ?? null));
export const canMakeClips = () => recorderKind() !== null && "captureStream" in HTMLCanvasElement.prototype;

/** At most 720p, with even sides as video needs them. */
export function clipSize(w: number, h: number): { width: number; height: number } {
  const scale = Math.min(1, 720 / Math.min(w, h), 1280 / Math.max(w, h));
  const even = (n: number) => Math.max(2, Math.round((n * scale) / 2) * 2);
  return { width: even(w), height: even(h) };
}

const once = (el: HTMLMediaElement, event: string, ms = 10_000) =>
  new Promise<void>((resolve, reject) => {
    const fail = () => reject(new Error("This phone can't read that video. Try another one."));
    const timer = setTimeout(fail, ms);
    el.addEventListener(event, () => (clearTimeout(timer), resolve()), { once: true });
    el.addEventListener("error", () => (clearTimeout(timer), fail()), { once: true });
  });

/** Loads a video far enough to draw it. Recordings made by browsers don't say how long they are, so that is looked up. */
export async function openVideo(url: string, muted: boolean): Promise<HTMLVideoElement> {
  const video = document.createElement("video");
  video.playsInline = true;
  video.muted = muted;
  video.preload = "auto";
  const loaded = once(video, "loadeddata");
  video.src = url;
  await loaded;
  if (!video.videoWidth) throw new Error("This phone can't read that video. Try another one.");
  if (!Number.isFinite(video.duration)) {
    const found = once(video, "seeked");
    video.currentTime = 1e7;
    await found;
    if (!Number.isFinite(video.duration)) throw new Error("This phone can't read that video. Try another one.");
  }
  return video;
}

export async function seekTo(video: HTMLVideoElement, seconds: number): Promise<void> {
  const found = once(video, "seeked");
  video.currentTime = Math.max(0.001, seconds);
  await found;
}

export function closeVideo(video: HTMLVideoElement) {
  video.pause();
  video.removeAttribute("src");
  video.load();
}

/** Plays the chosen part once and records it. Takes as long as the clip is. */
export async function makeClip(
  file: Blob,
  opts: { start: number; seconds: number; sound: boolean; layout: Layout; cut: CropRect; onProgress: (share: number) => void; signal: AbortSignal }
): Promise<Clip> {
  const type = recorderKind();
  if (!type) throw new Error("This device can't prepare videos.");
  const url = URL.createObjectURL(file);
  let video: HTMLVideoElement | null = null;
  let audio: AudioContext | null = null;
  try {
    // Created in the tap that started this, or the phone keeps it silent
    if (opts.sound) audio = new AudioContext();
    const source = (video = await openVideo(url, !opts.sound));
    await seekTo(source, opts.start);

    const { width, height } = clipSize(opts.cut.w, opts.cut.h);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { alpha: false })!;
    ctx.setTransform(...cutTransform({ w: source.videoWidth, h: source.videoHeight }, opts.layout, opts.cut, { w: width, h: height }));
    ctx.drawImage(source, 0, 0);
    const poster = smallPicture(canvas);

    const stream = canvas.captureStream(30);
    if (audio) {
      const out = audio.createMediaStreamDestination();
      audio.createMediaElementSource(source).connect(out);
      for (const t of out.stream.getAudioTracks()) stream.addTrack(t);
      await audio.resume();
    }
    const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: BITS, audioBitsPerSecond: 96_000 });
    const parts: Blob[] = [];
    recorder.ondataavailable = (e) => e.data.size && parts.push(e.data);
    const end = Math.min(opts.start + opts.seconds, source.duration);

    await new Promise<void>((resolve, reject) => {
      let frame = 0;
      const finish = (err?: Error) => {
        cancelAnimationFrame(frame);
        source.pause();
        document.removeEventListener("visibilitychange", hidden);
        opts.signal.removeEventListener("abort", stopped);
        if (recorder.state === "inactive") return err ? reject(err) : resolve();
        recorder.onstop = () => (err ? reject(err) : resolve());
        recorder.stop();
      };
      const stopped = () => finish(new DOMException("Cancelled", "AbortError"));
      // In the background no pictures are drawn
      const hidden = () => document.visibilityState === "hidden" && finish(new Error("Keep Anvil open while the video is prepared."));
      opts.signal.addEventListener("abort", stopped);
      document.addEventListener("visibilitychange", hidden);
      recorder.onerror = () => finish(new Error("The video could not be prepared."));
      const draw = () => {
        ctx.drawImage(source, 0, 0);
        opts.onProgress(Math.min(1, (source.currentTime - opts.start) / (end - opts.start)));
        if (source.ended || source.currentTime >= end) finish();
        else frame = requestAnimationFrame(draw);
      };
      recorder.start(1000);
      source.play().then(draw, () => finish(new Error("The video could not be played.")));
    });
    const blob = new Blob(parts, { type: type.split(";")[0] });
    if (blob.size < 1000) throw new Error("The video could not be prepared.");
    return { blob, poster, seconds: Math.max(0.5, Math.round((end - opts.start) * 10) / 10), width, height };
  } finally {
    void audio?.close();
    if (video) closeVideo(video);
    URL.revokeObjectURL(url);
  }
}

function smallPicture(from: HTMLCanvasElement): string {
  const scale = Math.min(1, 640 / Math.max(from.width, from.height));
  const c = document.createElement("canvas");
  c.width = Math.round(from.width * scale);
  c.height = Math.round(from.height * scale);
  c.getContext("2d")!.drawImage(from, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.7);
}
