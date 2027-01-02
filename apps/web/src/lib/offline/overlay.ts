import type { DayNutrition, NutritionGoal, NutritionLogEntry, Workout } from "../types";
import { scaleNutrients } from "@anvil/shared";
import { workoutStartDay } from "../local-day";
import { bodyEntry, foodEntries, waterEntry, type WaitingItem } from "./waiting";

const SLOTS = ["breakfast", "lunch", "dinner", "snacks"] as const;
const round1 = (n: number) => Math.round(n * 10) / 10;
const lastPart = (path: string) => path.slice(path.lastIndexOf("/") + 1);
const NUTRIENTS = ["calories_kcal", "protein_g", "carbs_g", "fat_g", "fiber_g", "sugar_g", "sodium_mg"] as const;

/** The same rules the server applies: a new amount scales the nutrients along. */
export function editEntry(entry: NutritionLogEntry, change: Record<string, unknown>): NutritionLogEntry {
  const next = { ...entry, ...change, waiting: true } as NutritionLogEntry;
  if (typeof change.quantity === "number" && change.calories_kcal === undefined && entry.quantity > 0) {
    const ratio = change.quantity / entry.quantity;
    for (const n of NUTRIENTS) next[n] = Math.round(entry[n] * ratio * 100) / 100;
    next.nutrients = scaleNutrients(entry.nutrients, ratio);
  }
  return next;
}

export function dayWithWaiting(day: DayNutrition, items: WaitingItem[], goals: NutritionGoal[] = []): DayNutrition {
  let entries = SLOTS.flatMap((s) => day.meals[s] ?? []);
  let water = day.water_logs;
  let head: Partial<DayNutrition> = {};
  let changed = false;

  for (const item of items) {
    const id = lastPart(item.path);
    if (item.kind === "food") {
      const fresh = foodEntries(item).filter((e) => e.logged_date === day.date && !entries.some((o) => o.id === e.id));
      entries = [...entries, ...fresh];
    } else if (item.kind === "food_edit") {
      const old = entries.find((e) => e.id === id) ?? item.entry;
      entries = entries.filter((e) => e.id !== id);
      if (old) {
        const next = editEntry(old, item.body ?? {});
        if (next.logged_date === day.date) entries.push(next);
      }
    } else if (item.kind === "food_delete") {
      entries = entries.filter((e) => e.id !== id);
    } else if (item.kind === "water") {
      const log = waterEntry(item);
      if (item.body?.logged_date === day.date && !water.some((w) => w.id === log.id)) water = [...water, log];
    } else if (item.kind === "water_delete") {
      water = water.filter((w) => w.id !== id);
    } else if (item.kind === "day_type" && item.body?.date === day.date) {
      const dayType = item.body.day_type as DayNutrition["day_type"];
      const goal = goals.find((g) => g.day_type === dayType) ?? goals.find((g) => g.day_type === "default");
      head = { day_type: dayType, day_type_source: "override" };
      if (goal) {
        const { day_type: _, ...target } = goal;
        head.target = { ...day.target, ...target, calories_kcal: goal.calories_kcal + (day.burned_calories_kcal ?? 0) };
      }
    } else continue;
    changed = true;
  }
  if (!changed) return day;

  entries.sort((a, b) => a.logged_at.localeCompare(b.logged_at));
  const totals = { ...day.totals, water_ml: water.reduce((s, w) => s + w.amount_ml, 0) };
  for (const n of NUTRIENTS) totals[n] = round1(entries.reduce((s, e) => s + e[n], 0));
  const meals = Object.fromEntries(SLOTS.map((s) => [s, entries.filter((e) => e.meal_slot === s)])) as DayNutrition["meals"];
  return { ...day, ...head, meals, water_logs: water, totals };
}

/** Adds what is still waiting to a server answer, so the user sees everything they tracked. */
export function withWaiting(path: string, answer: unknown, items: WaitingItem[], goals?: NutritionGoal[]): unknown {
  if (!items.length || !answer || typeof answer !== "object") return answer;
  const url = new URL(path, "http://x");
  const limit = Number(url.searchParams.get("limit") ?? 0) || Infinity;

  if (url.pathname === "/api/v1/nutrition/logs") {
    const a = answer as { days: DayNutrition[] };
    return { ...a, days: a.days.map((d) => dayWithWaiting(d, items, goals)) };
  }
  if (url.pathname === "/api/v1/metrics/body") {
    const a = answer as { metrics: { id: string; recorded_date: string; recorded_at?: string }[] };
    const fresh = items
      .filter((i) => i.kind === "body")
      .map((i) => bodyEntry(i) as unknown as (typeof a.metrics)[number])
      .filter((m) => !a.metrics.some((o) => o.id === m.id));
    if (!fresh.length) return answer;
    const when = (m: (typeof a.metrics)[number]) => `${m.recorded_date} ${m.recorded_at ?? ""}`;
    return { ...a, metrics: [...fresh, ...a.metrics].sort((x, y) => when(y).localeCompare(when(x))).slice(0, limit) };
  }
  if (url.pathname === "/api/v1/workouts") {
    const a = answer as { workouts: Workout[] };
    const from = url.searchParams.get("from") ?? "";
    const to = url.searchParams.get("to") ?? "9999";
    const fresh = items
      .flatMap((i) => (i.workout ? [i.workout] : []))
      .filter((w) => !a.workouts.some((o) => o.id === w.id))
      .filter((w) => workoutStartDay(w) >= from && workoutStartDay(w) <= to);
    if (!fresh.length) return answer;
    return { ...a, workouts: [...fresh, ...a.workouts].sort((x, y) => y.start_time.localeCompare(x.start_time)).slice(0, limit) };
  }
  return answer;
}
