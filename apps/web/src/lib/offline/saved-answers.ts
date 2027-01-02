import type { DayNutrition, Exercise, FoodItem, NutritionLogEntry, Workout } from "../types";
import { get, list, put, remove, removeAll } from "./device-store";

interface Saved {
  key: string;
  path: string;
  at: number;
  body: unknown;
}

/** Only what tracking needs. Nothing about other people except the feed that was already on screen. */
const KEPT =
  /^\/api\/v1\/(auth\/me|nutrition\/(logs|goals|usual)|meals|metrics\/body|workouts(\/analytics\/.*)?|routines|routine-folders|exercises(\/.*)?|foods\/.*|recipes|health-connect\/summary|ranks|social\/feed)$/;
const MAX_ANSWERS = 250;

const pathname = (path: string) => path.split("?")[0];
export const isKept = (path: string) => KEPT.test(pathname(path));
const keyOf = (account: string, path: string) => `${account}|${path.replace(/\?$/, "")}`;

export async function saveAnswer(account: string, path: string, body: unknown): Promise<void> {
  try {
    const key = keyOf(account, path);
    await put("answers", key, { key, path, at: Date.now(), body } satisfies Saved);
  } catch {
    // no space left: the app still works while online
  }
}

export const clearAnswers = (account: string) => removeAll("answers", `${account}|`).catch(() => {});

export async function answerAge(account: string, path: string): Promise<number> {
  const saved = await get<Saved>("answers", keyOf(account, path)).catch(() => undefined);
  return saved ? Date.now() - saved.at : Infinity;
}

export async function dropOldAnswers(account: string): Promise<void> {
  try {
    const all = await list<Saved>("answers", `${account}|`);
    const old = all.sort((a, b) => b.at - a.at).slice(MAX_ANSWERS);
    for (const s of old) await remove("answers", s.key);
  } catch {
    // tried again next time
  }
}

const hasWords = (haystack: string, q: string) => {
  const h = haystack.toLowerCase();
  return q.toLowerCase().split(/\s+/).filter(Boolean).every((w) => h.includes(w));
};

/** An empty day with the goal of the newest day this device knows. */
export function blankDay(date: string, like: DayNutrition): DayNutrition {
  const none = { calories_kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0, fiber_g: 0, sugar_g: 0, sodium_mg: 0, water_ml: 0 };
  return {
    ...like,
    date,
    day_type: like.target_mode === "same" ? like.day_type : "rest",
    day_type_source: "default",
    burned_calories_kcal: 0,
    active_calories_kcal: 0,
    active_estimated: false,
    total_burned_kcal: 0,
    workout_burned_kcal: 0,
    health_synced: false,
    // Yesterday's activity does not raise today's goal
    target: { ...like.target, calories_kcal: like.target.calories_kcal - (like.burned_calories_kcal ?? 0) },
    totals: none,
    meals: { breakfast: [], lunch: [], dinner: [], snacks: [] },
    water_logs: [],
  };
}

/** One serving of a food, worked out from an entry it was logged with. */
function foodFromEntry(e: NutritionLogEntry, id: string): FoodItem {
  const one = (n: number) => Math.round((n / (e.quantity || 1)) * 100) / 100;
  return {
    id,
    user_id: null,
    source: "custom",
    external_id: null,
    barcode: null,
    name: e.name,
    brand: e.brand,
    serving_size: e.serving_size,
    serving_unit: e.serving_unit,
    calories_kcal: one(e.calories_kcal),
    protein_g: one(e.protein_g),
    carbs_g: one(e.carbs_g),
    fat_g: one(e.fat_g),
    fiber_g: one(e.fiber_g),
    sugar_g: one(e.sugar_g),
    sodium_mg: one(e.sodium_mg),
    is_favorite: false,
  };
}

/** Works an answer out from others that were saved, for a day, search or list this device has not asked for before. */
export function derive(path: string, saved: { path: string; at: number; body: unknown }[]): unknown {
  const url = new URL(path, "http://x");
  const p = url.pathname;
  const q = url.searchParams;
  const newest = [...saved].sort((a, b) => b.at - a.at);
  const at = <T>(name: string) => newest.filter((s) => pathname(s.path) === name).map((s) => s.body as T);

  if (p === "/api/v1/nutrition/logs") {
    const date = q.get("from");
    if (!date || date !== q.get("to")) return undefined;
    const days = at<{ days: DayNutrition[] }>(p).flatMap((a) => a.days);
    const like = days.sort((a, b) => b.date.localeCompare(a.date))[0];
    return like && { days: [days.find((d) => d.date === date) ?? blankDay(date, like)], entries: [] };
  }

  if (p.startsWith("/api/v1/foods/")) {
    const known = new Map<string, FoodItem>();
    const eaten = at<{ days: DayNutrition[] }>("/api/v1/nutrition/logs").flatMap((a) => a.days);
    for (const e of eaten.sort((a, b) => b.date.localeCompare(a.date)).flatMap((d) => Object.values(d.meals).flat())) {
      if (e.food_id && !known.has(e.food_id)) known.set(e.food_id, foodFromEntry(e, e.food_id));
    }
    const full = new Set<string>();
    for (const s of newest) {
      if (!s.path.startsWith("/api/v1/foods/")) continue;
      const b = s.body as { foods?: FoodItem[]; food?: FoodItem };
      for (const f of [...(b.foods ?? []), ...(b.food ? [b.food] : [])]) {
        // The food itself knows more than the entry it was logged with
        if (!full.has(f.id)) known.set(f.id, f);
        full.add(f.id);
      }
    }
    const all = [...known.values()];
    if (p.endsWith("/search")) {
      const source = q.get("source") ?? "all";
      const foods = all
        .filter((f) => (source === "all" || f.source === source) && hasWords(`${f.name} ${f.brand ?? ""}`, q.get("q") ?? ""))
        .sort((a, b) => Number(b.is_favorite) - Number(a.is_favorite))
        .slice(0, 60);
      return { foods, count: foods.length };
    }
    const last = decodeURIComponent(p.slice(p.lastIndexOf("/") + 1));
    const food = p.includes("/barcode/") ? all.find((f) => f.barcode === last) : known.get(last);
    return food && { food, usage_count: 0, last_logged_at: null };
  }

  if (p === "/api/v1/exercises") {
    const full = newest.find((s) => s.path.replace(/\?$/, "") === p)?.body as { exercises: Exercise[] } | undefined;
    if (!full) return undefined;
    const muscle = q.get("muscle_group");
    const equipment = q.get("equipment");
    const exercises = full.exercises.filter(
      (e) => (!muscle || e.primary_muscle === muscle) && (!equipment || e.equipment === equipment) && hasWords(e.name, q.get("q") ?? "")
    );
    return { exercises, count: exercises.length };
  }

  const previous = p.match(/^\/api\/v1\/exercises\/([^/]+)\/previous-sets$/);
  if (previous) {
    const done = at<{ workouts: Workout[] }>("/api/v1/workouts")
      .flatMap((a) => a.workouts)
      .filter((w) => w.status === "completed" && w.exercises.some((e) => e.exercise_id === previous[1]))
      .sort((a, b) => b.start_time.localeCompare(a.start_time))[0];
    return { sets: done?.exercises.find((e) => e.exercise_id === previous[1])?.sets ?? [] };
  }

  if (p === "/api/v1/workouts" || p === "/api/v1/metrics/body") {
    const limit = Number(q.get("limit") ?? 0) || 100;
    const plain = newest.filter((s) => pathname(s.path) === p && !s.path.includes("from="));
    const field = p.endsWith("/body") ? "metrics" : "workouts";
    const longest = plain.map((s) => (s.body as Record<string, unknown[]>)[field]).sort((a, b) => b.length - a.length)[0];
    if (!longest || q.get("from")) return undefined;
    return { [field]: longest.slice(0, limit) };
  }

  // Another meal's usual foods are still better than none
  if (p === "/api/v1/routines" || p === "/api/v1/nutrition/usual") return at(p)[0];
  return undefined;
}

export async function answerFromDevice(account: string, path: string): Promise<unknown> {
  try {
    const exact = await get<Saved>("answers", keyOf(account, path));
    if (exact) return exact.body;
    return derive(path, await list<Saved>("answers", `${account}|`));
  } catch {
    return undefined;
  }
}

/** Every saved answer of one address, for example all days that were opened. */
export async function answersFor<T>(account: string, name: string): Promise<T[]> {
  const all = await list<Saved>("answers", `${account}|${name}`).catch(() => []);
  return all.filter((s) => pathname(s.path) === name).map((s) => s.body as T);
}
