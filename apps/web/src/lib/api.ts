import { CapacitorHttp } from "@capacitor/core";
import { isNativeApp, resolveApiUrl } from "./platform";
import { OfflineError, checkConnection, isOffline, serverAnswered, untilOffline } from "./offline/connection";
import { answerFromDevice, answersFor, clearAnswers, isKept, saveAnswer } from "./offline/saved-answers";
import { withWaiting } from "./offline/overlay";
import {
  addWaiting,
  foodEntries,
  forgetLoaded,
  loadWaiting,
  localAnswer,
  mayWait,
  sendWaiting,
  stillWaiting,
  toWaitingItem,
  useWaiting,
  type Verdict,
  type WaitingItem,
} from "./offline/waiting";
import type { DayNutrition, NutritionGoal, Workout } from "./types";

const TOKEN_KEY = "anvil_jwt_token";
/** Fired when the server no longer accepts this session, for example after a password change elsewhere. */
export const SESSION_ENDED = "anvil-session-ended";

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

/** Whose data this is, read from the session. Keeps saved data of two accounts on one device apart. */
export function accountId(token = getStoredToken()): string | null {
  try {
    const part = token!.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return (JSON.parse(atob(part)) as { sub?: string }).sub ?? null;
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  const before = accountId();
  if (before && accountId(token) !== before) {
    // Entries that were not sent yet stay on the device, for when this account signs in again
    void clearAnswers(before);
    forgetLoaded();
  }
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

export class ApiError extends Error {
  status: number;
  data: unknown;
  constructor(status: number, message: string, data?: unknown) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

async function nativeHttpFallback<T>(
  url: string,
  method: string,
  headers: Headers,
  body: BodyInit | null | undefined
): Promise<T> {
  const headerRecord: Record<string, string> = {};
  headers.forEach((value, key) => {
    headerRecord[key] = value;
  });

  let data: unknown = undefined;
  if (typeof body === "string" && body.length > 0) {
    const contentType = headers.get("Content-Type") ?? "";
    if (contentType.includes("application/json")) {
      try {
        data = JSON.parse(body);
      } catch {
        data = body;
      }
    } else {
      data = body;
    }
  }

  const res = await CapacitorHttp.request({
    url,
    method: method.toUpperCase(),
    headers: headerRecord,
    data,
    responseType: "json",
  }).catch(() => {
    throw new OfflineError();
  });
  if (res.status >= 500 && (typeof res.data !== "object" || !res.data)) throw new OfflineError();
  serverAnswered();

  if (res.status === 204) {
    return undefined as T;
  }

  const payload = res.data;
  if (res.status >= 400) {
    const msg =
      (payload &&
        typeof payload === "object" &&
        "message" in payload &&
        String((payload as { message: unknown }).message)) ||
      `Request failed (${res.status})`;
    throw new ApiError(res.status, msg, payload);
  }

  return payload as T;
}

/** One request to the server, without anything saved on the device. */
async function requestServer<T = unknown>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers);
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  if (options.body && !(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const url = resolveApiUrl(path);
  // Without a connection some phones wait a minute before they give up
  const signal = options.signal ?? (isOffline() ? AbortSignal.timeout(8_000) : undefined);
  let res: Response;
  try {
    res = await fetch(url, {
      ...options,
      signal,
      headers,
      ...(isNativeApp() ? {} : { credentials: "include" as RequestCredentials }),
    });
  } catch {
    if (isNativeApp() && !(options.body instanceof FormData) && !options.signal?.aborted) {
      return nativeHttpFallback<T>(url, options.method ?? "GET", headers, options.body);
    }
    throw new OfflineError();
  }

  if (res.status === 204) {
    serverAnswered();
    return undefined as T;
  }

  const contentType = res.headers.get("content-type") ?? "";
  // Anvil always answers errors as JSON: this is a proxy in front of a server that is down, or a Wi-Fi login page
  if ((res.status >= 500 && !contentType.includes("application/json")) || (res.ok && contentType.includes("text/html"))) {
    throw new OfflineError();
  }
  const payload = contentType.includes("application/json")
    ? await res.json().catch(() => {
        throw new OfflineError();
      })
    : await res.text().catch(() => null);
  serverAnswered();

  if (!res.ok) {
    const ended = (payload as { error?: string } | null)?.error === "session_ended";
    if (ended && token && token === getStoredToken()) window.dispatchEvent(new Event(SESSION_ENDED));
    const msg =
      (payload && typeof payload === "object" && "message" in payload && String((payload as { message: unknown }).message)) ||
      `Request failed (${res.status})`;
    throw new ApiError(res.status, msg, payload);
  }

  return payload as T;
}

/** Adds what is waiting to an answer, with the goals a switched day type needs. */
async function complete<T>(account: string, path: string, answer: unknown): Promise<T> {
  await loadWaiting(account);
  const items = useWaiting.getState().items;
  const goals = items.some((i) => i.kind === "day_type")
    ? ((await answerFromDevice(account, "/api/v1/nutrition/goals")) as { goals: NutritionGoal[] } | undefined)?.goals
    : undefined;
  return withWaiting(path, answer, items, goals) as T;
}

/** Reads from the server, or from what this device saved when the server can't be reached. */
async function readKept<T>(account: string, path: string, options: RequestInit): Promise<T> {
  const fetchNow = async () => {
    const fresh = await untilOffline((signal) => requestServer<unknown>(path, { ...options, signal }));
    if (accountId() === account) void saveAnswer(account, path, fresh);
    return complete<T>(account, path, fresh);
  };
  if (!isOffline()) {
    try {
      return await fetchNow();
    } catch (err) {
      if (!(err instanceof OfflineError)) throw err;
      // A short hiccup: the server is there after all
      if (!isOffline() && (await checkConnection())) return fetchNow();
    }
  }
  const saved = await answerFromDevice(account, path);
  if (saved === undefined) return requestServer<T>(path, options);
  return complete<T>(account, path, saved);
}

const sendItem = (item: WaitingItem) =>
  untilOffline((signal) =>
    requestServer(item.path, { method: item.method, body: item.body ? JSON.stringify(item.body) : undefined, signal })
  );

const MAX_TRIES = 3;
export function judgeAnswer(err: unknown, item: WaitingItem): Verdict {
  if (!(err instanceof ApiError)) return "later";
  if (err.status === 401 || err.status === 408 || err.status === 429) return "later";
  // Changed or removed on another device in the meantime
  if (err.status === 404 && item.method !== "POST") return "gone";
  if (err.status >= 500 && (item.tries ?? 0) < MAX_TRIES) return "later";
  return "refused";
}

/** Sends everything that was tracked offline. Returns what the server took. */
export async function sendTracked(): Promise<WaitingItem[]> {
  const account = accountId();
  if (!account) return [];
  await loadWaiting(account);
  if (!stillWaiting().length) return [];
  return sendWaiting(account, sendItem, judgeAnswer);
}

let onSent: ((items: WaitingItem[]) => void) | null = null;
export function whenTrackedSent(run: ((items: WaitingItem[]) => void) | null): void {
  onSent = run;
}
export const sendTrackedNow = () =>
  sendTracked().then((items) => {
    if (items.length) onSent?.(items);
  });

/** The entry an edit is about, so it can be shown on another day too. */
async function findEntry(account: string, id: string) {
  const known = [...useWaiting.getState().items].reverse().find((i) => i.kind === "food_edit" && i.path.endsWith(id))?.entry;
  if (known) return known;
  for (const i of useWaiting.getState().items) {
    const e = i.kind === "food" && foodEntries(i).find((x) => x.id === id);
    if (e) return e;
  }
  const days = await answersFor<{ days: DayNutrition[] }>(account, "/api/v1/nutrition/logs");
  return days.flatMap((a) => a.days).flatMap((d) => Object.values(d.meals).flat()).find((e) => e.id === id);
}

/** Sends what the user tracked, or keeps it on the device until the server can be reached. */
async function sendOrKeep<T>(item: WaitingItem): Promise<T> {
  await loadWaiting(item.account);
  if (!isOffline() && !stillWaiting().length) {
    try {
      return (await sendItem(item)) as T;
    } catch (err) {
      if (!(err instanceof OfflineError)) throw err;
    }
  }
  if (item.kind === "food_edit") item.entry = await findEntry(item.account, item.path.slice(item.path.lastIndexOf("/") + 1));
  await addWaiting(item);
  // Not awaited: the user can go on at once
  void checkConnection().then((ok) => (ok ? sendTrackedNow() : undefined));
  return localAnswer(item) as T;
}

export async function apiRequest<T = unknown>(path: string, options: RequestInit = {}): Promise<T> {
  const account = accountId();
  const method = (options.method ?? "GET").toUpperCase();
  if (account && method === "GET" && isKept(path)) return readKept<T>(account, path, options);
  if (account && mayWait(method, path)) {
    const item = toWaitingItem(account, method, path, options.body ? JSON.parse(String(options.body)) : undefined);
    if (item) return sendOrKeep<T>(item);
  }
  return requestServer<T>(path, options);
}

/** Finishes a workout. `done` is what the user sees until the server has it. */
export function sendFinishedWorkout<T>(id: string, body: Record<string, unknown>, done: Workout): Promise<T> {
  const account = accountId();
  const item = account && toWaitingItem(account, "POST", `/api/v1/workouts/active/${id}/finish`, body);
  if (!item) return Promise.reject(new Error("Please sign in again."));
  return sendOrKeep<T>({ ...item, workout: done });
}

export function apiGet<T>(path: string): Promise<T> {
  return apiRequest<T>(path, { method: "GET" });
}

export function apiPost<T>(path: string, body?: unknown): Promise<T> {
  return apiRequest<T>(path, {
    method: "POST",
    body: body instanceof FormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
  });
}

export function apiPut<T>(path: string, body?: unknown): Promise<T> {
  return apiRequest<T>(path, {
    method: "PUT",
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

export function apiPatch<T>(path: string, body?: unknown): Promise<T> {
  return apiRequest<T>(path, {
    method: "PATCH",
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

export function apiDelete<T>(path: string): Promise<T> {
  return apiRequest<T>(path, { method: "DELETE" });
}
