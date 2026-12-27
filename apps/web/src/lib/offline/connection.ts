import { CapacitorHttp } from "@capacitor/core";
import { create } from "zustand";
import { isNativeApp, resolveApiUrl } from "../platform";

/** The server could not be reached. Thrown instead of the browser's own wording. */
export class OfflineError extends Error {
  constructor(message = "You're offline. This needs a connection.") {
    super(message);
    this.name = "OfflineError";
  }
}

interface ConnectionState {
  offline: boolean;
  /** The user swiped the notice away; it stays away until the next time the connection is lost. */
  dismissed: boolean;
  dismiss: () => void;
}

export const useConnection = create<ConnectionState>((set) => ({
  offline: typeof navigator !== "undefined" && navigator.onLine === false,
  dismissed: false,
  dismiss: () => set({ dismissed: true }),
}));

export const isOffline = () => useConnection.getState().offline;

const ONLINE_BEAT_MS = 30_000;
const OFFLINE_BEATS_MS = [3_000, 5_000, 10_000, 20_000];
let lastAnswerAt = 0;
let failedBeats = 0;

/** Any answer of the server proves that it can be reached. */
export function serverAnswered(): void {
  lastAnswerAt = Date.now();
  failedBeats = 0;
  if (isOffline()) useConnection.setState({ offline: false, dismissed: false });
}

async function answersWithJson(path: string, timeoutMs: number): Promise<boolean> {
  const url = resolveApiUrl(path);
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: stop.signal, cache: "no-store" });
    return res.ok && (res.headers.get("content-type") ?? "").includes("application/json");
  } catch {
    if (!isNativeApp() || stop.signal.aborted) return false;
    try {
      const res = await CapacitorHttp.get({ url, connectTimeout: timeoutMs, readTimeout: timeoutMs });
      return res.status < 400 && typeof res.data === "object" && res.data !== null;
    } catch {
      return false;
    }
  } finally {
    clearTimeout(timer);
  }
}

/** Some reverse proxies pass on only /api, so a second address is tried before giving up. */
const beat = async (timeoutMs: number) =>
  (await answersWithJson("/health", timeoutMs)) || answersWithJson("/api/v1/auth/providers", timeoutMs);

let checking: Promise<boolean> | null = null;

async function reach(): Promise<boolean> {
  const from = Date.now();
  if (await beat(3_000)) return true;
  // Right after waking up or changing networks the first request often fails at once
  if (isOffline() || Date.now() - from > 1_000) return false;
  await new Promise((r) => setTimeout(r, 600));
  return beat(2_000);
}

/** Asks the server for a sign of life. True when it answers. */
export function checkConnection(): Promise<boolean> {
  checking ??= reach()
    .then((ok) => {
      if (ok) serverAnswered();
      else {
        failedBeats += 1;
        useConnection.setState({ offline: true });
      }
      return ok;
    })
    .finally(() => {
      checking = null;
    });
  return checking;
}

/** Regular heartbeat while the app is in front. Returns a function that ends it. */
export function startHeartbeat(onBeat: () => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let ended = false;
  const visible = () => document.visibilityState === "visible";
  const plan = () => {
    clearTimeout(timer);
    if (ended || !visible()) return;
    const wait = isOffline() ? OFFLINE_BEATS_MS[Math.min(failedBeats, OFFLINE_BEATS_MS.length - 1)] : ONLINE_BEAT_MS;
    timer = setTimeout(() => void tick(), wait);
  };
  const tick = async (now = false) => {
    if (now || isOffline() || Date.now() - lastAnswerAt > ONLINE_BEAT_MS - 2_000) await checkConnection();
    if (!isOffline()) onBeat();
    plan();
  };
  const look = () => {
    if (visible()) void tick(true);
  };
  const changed = useConnection.subscribe((s, before) => {
    if (s.offline !== before.offline) plan();
  });
  window.addEventListener("online", look);
  window.addEventListener("offline", look);
  window.addEventListener("anvilAppResume", look);
  document.addEventListener("visibilitychange", look);
  look();
  return () => {
    ended = true;
    clearTimeout(timer);
    changed();
    window.removeEventListener("online", look);
    window.removeEventListener("offline", look);
    window.removeEventListener("anvilAppResume", look);
    document.removeEventListener("visibilitychange", look);
  };
}

const SLOW_MS = 2_000;

/** Runs a request, but stops waiting for it as soon as the connection turns out to be gone. */
export function untilOffline<T>(request: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const stop = new AbortController();
  return new Promise<T>((resolve, reject) => {
    const slow = setTimeout(() => void checkConnection(), SLOW_MS);
    const unwatch = useConnection.subscribe((s) => {
      if (!s.offline) return;
      reject(new OfflineError());
      stop.abort();
    });
    request(stop.signal)
      .then(resolve, reject)
      .finally(() => {
        clearTimeout(slow);
        unwatch();
      });
  });
}
