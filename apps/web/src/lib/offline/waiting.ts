import { create } from "zustand";
import type { DayNutrition, NutritionLogEntry, Workout } from "../types";
import { list, put, remove } from "./device-store";

export type WaitingKind = "food" | "water" | "body" | "day_type" | "food_edit" | "food_delete" | "water_delete" | "workout" | "workout_discard";

/** Something the user did that the server doesn't know about yet. */
export interface WaitingItem {
  id: string;
  account: string;
  kind: WaitingKind;
  method: "POST" | "PUT" | "PATCH" | "DELETE";
  path: string;
  body?: Record<string, unknown>;
  label: string;
  /** When it was tracked, in milliseconds. Also the order it is sent in. */
  at: number;
  /** For showing it before the server has it */
  workout?: Workout;
  entry?: NutritionLogEntry;
  tries?: number;
  /** Why the server refused it. Refused items stay until the user decides. */
  error?: string;
}

interface WaitingState {
  items: WaitingItem[];
  sending: boolean;
  /** How many were sent last, for the short notice */
  sent: number;
}
export const useWaiting = create<WaitingState>(() => ({ items: [], sending: false, sent: 0 }));

/** Also works on self-hosted pages without https, where randomUUID is missing. */
export function newId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const hex = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

type Body = Record<string, unknown>;
interface Rule {
  method: WaitingItem["method"];
  path: RegExp;
  kind: WaitingKind;
  label: (body: Body) => string;
}

const entriesOf = (body: Body) => (Array.isArray(body.entries) ? (body.entries as Body[]) : [body]);

const RULES: Rule[] = [
  {
    method: "POST",
    path: /^\/api\/v1\/nutrition\/logs$/,
    kind: "food",
    label: (b) => {
      const all = entriesOf(b);
      return all.length === 1 ? String(all[0].name) : `${all.length} foods`;
    },
  },
  { method: "POST", path: /^\/api\/v1\/nutrition\/water$/, kind: "water", label: (b) => `Water, ${b.amount_ml} ml` },
  { method: "POST", path: /^\/api\/v1\/metrics\/body$/, kind: "body", label: () => "Body weight & measurements" },
  { method: "PUT", path: /^\/api\/v1\/nutrition\/day-type$/, kind: "day_type", label: (b) => (b.day_type === "training" ? "Training day" : "Rest day") },
  { method: "PATCH", path: /^\/api\/v1\/nutrition\/logs\/[^/]+$/, kind: "food_edit", label: () => "Changed food entry" },
  { method: "DELETE", path: /^\/api\/v1\/nutrition\/logs\/[^/]+$/, kind: "food_delete", label: () => "Removed food entry" },
  { method: "DELETE", path: /^\/api\/v1\/nutrition\/water\/[^/]+$/, kind: "water_delete", label: () => "Removed water" },
  { method: "POST", path: /^\/api\/v1\/workouts\/active\/[^/]+\/finish$/, kind: "workout", label: (b) => String(b.title ?? "Workout") },
  { method: "DELETE", path: /^\/api\/v1\/workouts\/active\/[^/]+$/, kind: "workout_discard", label: () => "Discarded workout" },
];

/** Whether a request can wait on the device until the server can be reached. */
export const mayWait = (method: string, path: string) => RULES.some((r) => r.method === method && r.path.test(path));

/** The item for a request that may wait, or null for everything that needs the server right away. */
export function toWaitingItem(account: string, method: string, path: string, body: Body = {}): WaitingItem | null {
  const rule = RULES.find((r) => r.method === method && r.path.test(path));
  if (!rule) return null;
  const withId = (b: Body): Body => ({ ...b, id: b.id ?? newId() });
  let own: Body | undefined = body;
  if (rule.kind === "food") own = Array.isArray(body.entries) ? { entries: entriesOf(body).map(withId) } : withId(body);
  else if (rule.kind === "water" || rule.kind === "body") own = withId(body);
  else if (method === "DELETE") own = undefined;
  return { id: newId(), account, kind: rule.kind, method: rule.method, path, body: own, label: rule.label(body), at: Date.now() };
}

/** The server fills in its own clock, which is wrong for something that is sent hours later. */
export function stampTime(item: WaitingItem): WaitingItem {
  const at = new Date(item.at).toISOString();
  const b = item.body;
  if (!b) return item;
  if (item.kind === "food") {
    const stamp = (e: Body) => ({ ...e, logged_at: e.logged_at ?? at });
    return { ...item, body: Array.isArray(b.entries) ? { entries: entriesOf(b).map(stamp) } : stamp(b) };
  }
  if (item.kind === "water") return { ...item, body: { ...b, logged_at: b.logged_at ?? at } };
  if (item.kind === "body") return { ...item, body: { ...b, recorded_at: b.recorded_at ?? at } };
  if (item.kind === "workout") return { ...item, body: { ...b, end_time: b.end_time ?? at } };
  return item;
}

const num = (v: unknown) => (typeof v === "number" ? v : 0);
const text = (v: unknown) => (typeof v === "string" ? v : null);

export const foodEntries = (item: WaitingItem): NutritionLogEntry[] =>
  entriesOf(item.body ?? {}).map((e) => ({
    id: String(e.id),
    logged_date: String(e.logged_date),
    logged_at: text(e.logged_at) ?? new Date(item.at).toISOString(),
    meal_slot: e.meal_slot as NutritionLogEntry["meal_slot"],
    entry_type: (text(e.entry_type) ?? "food") as NutritionLogEntry["entry_type"],
    food_id: text(e.food_id),
    recipe_id: text(e.recipe_id),
    name: String(e.name),
    brand: text(e.brand),
    quantity: num(e.quantity ?? 1),
    serving_size: num(e.serving_size ?? 1),
    serving_unit: text(e.serving_unit) ?? "serving",
    calories_kcal: num(e.calories_kcal),
    protein_g: num(e.protein_g),
    carbs_g: num(e.carbs_g),
    fat_g: num(e.fat_g),
    fiber_g: num(e.fiber_g),
    sugar_g: num(e.sugar_g),
    sodium_mg: num(e.sodium_mg),
    notes: text(e.notes),
    waiting: true,
  }));

export const waterEntry = (item: WaitingItem): DayNutrition["water_logs"][number] => ({
  id: String(item.body?.id),
  amount_ml: num(item.body?.amount_ml),
  logged_at: text(item.body?.logged_at) ?? new Date(item.at).toISOString(),
});

export const bodyEntry = (item: WaitingItem) => ({
  weight_kg: null,
  body_fat_pct: null,
  chest_cm: null,
  waist_cm: null,
  hips_cm: null,
  notes: null,
  recorded_at: new Date(item.at).toISOString(),
  ...item.body,
});

/** The answer the caller gets in place of the server's. */
export function localAnswer(item: WaitingItem): unknown {
  switch (item.kind) {
    case "food": {
      const entries = foodEntries(item);
      return { entries, entry: entries[0] };
    }
    case "water":
      return { log: waterEntry(item) };
    case "body":
      return { metric: bodyEntry(item) };
    case "day_type":
      return item.body;
    case "workout":
      return {
        workout: item.workout,
        new_prs: [],
        routine_diff_detected: false,
        routine_diff_summary: [],
        routine_updated: false,
        waiting: true,
      };
    default:
      return { ok: true };
  }
}

const key = (i: WaitingItem) => `${i.account}|${i.id}`;
let loaded: { account: string; done: Promise<void> } | null = null;

const show = (items: WaitingItem[]) => useWaiting.setState({ items: items.sort((a, b) => a.at - b.at) });

/** Reads what is still waiting for this account from the device, once. */
export function loadWaiting(account: string, again = false): Promise<void> {
  if (!loaded || loaded.account !== account || again) {
    loaded = {
      account,
      done: list<WaitingItem>("waiting", `${account}|`).then(show, () => show([])),
    };
  }
  return loaded.done;
}
export function forgetLoaded(): void {
  loaded = null;
  show([]);
}

export async function addWaiting(item: WaitingItem): Promise<void> {
  const items = useWaiting.getState().items;
  // Two taps within a millisecond must keep their order
  const at = Math.max(item.at, (items.at(-1)?.at ?? 0) + 1);
  const saved = { ...stampTime(item), at };
  await put("waiting", key(saved), saved);
  show([...useWaiting.getState().items, saved]);
}

export async function removeWaiting(item: WaitingItem): Promise<void> {
  await remove("waiting", key(item));
  show(useWaiting.getState().items.filter((i) => i.id !== item.id));
}

async function changeWaiting(item: WaitingItem): Promise<void> {
  await put("waiting", key(item), item);
  show(useWaiting.getState().items.map((i) => (i.id === item.id ? item : i)));
}

/** Puts refused items back in line. */
export async function retryRefused(): Promise<void> {
  for (const i of useWaiting.getState().items) if (i.error) await changeWaiting({ ...i, error: undefined, tries: 0 });
}

export const stillWaiting = () => useWaiting.getState().items.filter((i) => !i.error);

/** Whether something about this workout or entry has not reached the server yet. */
export const isWaitingFor = (id: string) => useWaiting.getState().items.some((i) => i.path.includes(id));

type Send = (item: WaitingItem) => Promise<unknown>;
export type Verdict = "gone" | "later" | "refused";

const idsIn = (item: WaitingItem) => (item.kind === "food" ? foodEntries(item).map((e) => e.id) : item.body?.id ? [String(item.body.id)] : []);

/** A server from before 0.57 gives entries its own ids: later changes must use those. */
async function useServerIds(item: WaitingItem, answer: unknown): Promise<void> {
  const a = answer as { entries?: { id: string }[]; log?: { id: string }; metric?: { id: string } } | undefined;
  const theirs = item.kind === "food" ? a?.entries?.map((e) => e.id) : [a?.log?.id ?? a?.metric?.id];
  const mine = idsIn(item);
  if (!theirs || theirs.length !== mine.length || mine.every((id) => theirs.includes(id))) return;
  for (const later of useWaiting.getState().items) {
    let raw = JSON.stringify(later);
    mine.forEach((id, n) => {
      const other = theirs[n];
      if (other) raw = raw.replaceAll(id, other);
    });
    if (later.id !== item.id) await changeWaiting(JSON.parse(raw) as WaitingItem);
  }
}

async function sendInOrder(account: string, send: Send, judge: (err: unknown, item: WaitingItem) => Verdict): Promise<WaitingItem[]> {
  await loadWaiting(account, true);
  const done: WaitingItem[] = [];
  for (;;) {
    const item = stillWaiting()[0];
    if (!item || item.account !== account) return done;
    // A change to something the server refused can only wait with it
    const refused = useWaiting.getState().items.find((i) => i.error && i.at < item.at && idsIn(i).some((id) => item.path.includes(id)));
    if (refused) {
      await changeWaiting({ ...item, error: refused.error });
      continue;
    }
    try {
      const answer = await send(item);
      await useServerIds(item, answer);
    } catch (err) {
      const verdict = judge(err, item);
      if (verdict === "later") {
        await changeWaiting({ ...item, tries: (item.tries ?? 0) + 1 });
        return done;
      }
      if (verdict === "refused") {
        await changeWaiting({ ...item, error: err instanceof Error ? err.message : "The server refused it" });
        continue;
      }
    }
    await removeWaiting(item);
    done.push(item);
  }
}

let running: Promise<WaitingItem[]> | null = null;

/** Sends everything that waits, oldest first. Only one tab and one run at a time. */
export function sendWaiting(account: string, send: Send, judge: (err: unknown, item: WaitingItem) => Verdict): Promise<WaitingItem[]> {
  running ??= (async () => {
    useWaiting.setState({ sending: true });
    try {
      const work = () => sendInOrder(account, send, judge);
      const done = await (typeof navigator !== "undefined" && navigator.locks ? navigator.locks.request("anvil-waiting", work) : work());
      if (done.length) useWaiting.setState({ sent: done.length });
      return done;
    } finally {
      useWaiting.setState({ sending: false });
      running = null;
    }
  })();
  return running;
}
