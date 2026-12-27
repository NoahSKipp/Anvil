import { registerPlugin } from "@capacitor/core";
import { todayIsoDate } from "@anvil/shared";
import { workoutStartDay } from "./local-day";
import { apiGet, getStoredToken } from "./api";
import { getPublicBaseUrl, isNativeApp } from "./platform";
import { addDays } from "./rotation";
import type { DayNutrition, Routine, User, Workout } from "./types";
import { mondayOf, planAhead, weekTraining } from "./widget-data";

export type AndroidWidgetType = "calendar" | "nutrition" | "quick_actions" | "next_up" | "week" | "water";
export type AndroidWidgetAction =
  | "open_workout"
  | "open_nutrition"
  | "start_workout"
  | "quick_food"
  | "add_water"
  | "open_notifications"
  /** With the routine to start */
  | `start_routine:${string}`;

export interface AndroidWidgetStatus {
  pinSupported: boolean;
  /** iPhone only: false when this copy was signed without the space the widgets read from. */
  available?: boolean;
  calendarCount: number;
  nutritionCount: number;
  quickActionsCount: number;
  /** These three are missing in apps before 0.57. */
  nextUpCount?: number;
  weekCount?: number;
  waterCount?: number;
  lastUpdatedMs: number;
}

interface AnvilWidgetsPluginInterface {
  syncWidgetData(opts: { json: string }): Promise<{ ok: boolean }>;
  clearWidgetData(): Promise<{ ok: boolean }>;
  getWidgetStatus(): Promise<AndroidWidgetStatus>;
  requestPinWidget(opts: { type: AndroidWidgetType }): Promise<{
    supported: boolean;
    requested: boolean;
  }>;
  getPendingWidgetAction(): Promise<{ action: string | null }>;
}

const AnvilWidgets = registerPlugin<AnvilWidgetsPluginInterface>("AnvilWidgets");

declare global {
  interface Window {
    __pendingAnvilWidgetAction?: string;
  }
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function formatLocalDate(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export async function syncAndroidWidgets(user: User | null | undefined): Promise<boolean> {
  if (!isNativeApp() || !user) return false;

  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const todayStr = todayIsoDate();
  // This month and this week, with a day to spare for workouts from another time zone
  const [from] = [formatLocalDate(new Date(year, now.getMonth(), 1)), mondayOf(todayStr)].sort();
  const to = formatLocalDate(new Date(year, now.getMonth() + 1, 0));
  const rotation = user.routine_rotation ?? null;

  const [workoutsRes, analyticsRes, nutritionRes, planRes] = await Promise.allSettled([
    apiGet<{ workouts: Workout[] }>(
      `/api/v1/workouts?from=${addDays(from, -1)}&to=${addDays(to, 1)}&status=completed&limit=100`
    ),
    apiGet<{ current_streak_days: number }>(`/api/v1/workouts/analytics/summary?days=30`),
    apiGet<{ days: DayNutrition[] }>(`/api/v1/nutrition/logs?from=${todayStr}&to=${todayStr}`),
    rotation
      ? Promise.all([apiGet<{ routines: Routine[] }>("/api/v1/routines"), apiGet<{ workouts: Workout[] }>("/api/v1/workouts?limit=60")]).then(
          ([r, w]) => planAhead(rotation, r.routines, w.workouts, todayStr)
        )
      : [],
  ]);

  const workoutDaysSet = new Set<number>();
  let workoutCount = 0;
  let totalDurationSeconds = 0;
  let totalVolumeKg = 0;

  if (workoutsRes.status === "fulfilled") {
    for (const w of workoutsRes.value.workouts ?? []) {
      if (Number.isNaN(Date.parse(w.start_time))) continue;
      const [y, m, d] = workoutStartDay(w).split("-").map(Number);
      if (y === year && m === month) {
        workoutDaysSet.add(d);
        workoutCount++;
        totalDurationSeconds += Number(w.duration_seconds ?? 0);
        totalVolumeKg += Number(w.total_volume_kg ?? 0);
      }
    }
  }

  const streakDays =
    analyticsRes.status === "fulfilled"
      ? Number(analyticsRes.value.current_streak_days ?? 0)
      : 0;

  const day =
    nutritionRes.status === "fulfilled" ? nutritionRes.value.days?.[0] ?? null : null;

  const payload = {
    apiBaseUrl: getPublicBaseUrl(),
    authToken: getStoredToken() ?? "",
    weightUnit: user.weight_unit === "lb" ? "lb" : "kg",
    waterUnit: user.water_unit === "oz" ? "oz" : "ml",
    // What could not be loaded is left out: the widgets keep what they show
    ...(workoutsRes.status === "fulfilled" && analyticsRes.status === "fulfilled"
      ? {
          calendar: {
            year,
            month,
            workoutDays: Array.from(workoutDaysSet).sort((a, b) => a - b),
            workoutCount,
            totalDurationSeconds,
            totalVolumeKg,
            streakDays,
          },
          week: weekTraining(workoutsRes.value.workouts ?? [], todayStr),
        }
      : {}),
    ...(planRes.status === "fulfilled" ? { plan: planRes.value } : {}),
    ...(day
      ? {
          nutrition: {
            date: day.date,
            dayType: day.day_type,
            calories: Number(day.totals?.calories_kcal ?? 0),
            caloriesTarget: Number(day.target?.calories_kcal ?? 2000),
            protein: Number(day.totals?.protein_g ?? 0),
            proteinTarget: Number(day.target?.protein_g ?? 150),
            carbs: Number(day.totals?.carbs_g ?? 0),
            carbsTarget: Number(day.target?.carbs_g ?? 200),
            fat: Number(day.totals?.fat_g ?? 0),
            fatTarget: Number(day.target?.fat_g ?? 70),
            waterMl: Number(day.totals?.water_ml ?? 0),
            waterTargetMl: Number(day.target?.water_ml ?? 2500),
          },
        }
      : {}),
  };

  try {
    const res = await AnvilWidgets.syncWidgetData({ json: JSON.stringify(payload) });
    return Boolean(res?.ok);
  } catch {
    return false;
  }
}

export async function clearAndroidWidgets(): Promise<void> {
  if (!isNativeApp()) return;
  try {
    await AnvilWidgets.clearWidgetData();
  } catch {
    // ignore on older APK versions
  }
}

export async function getAndroidWidgetStatus(): Promise<AndroidWidgetStatus | null> {
  if (!isNativeApp()) return null;
  try {
    return await AnvilWidgets.getWidgetStatus();
  } catch {
    return null;
  }
}

export async function pinAndroidWidget(
  type: AndroidWidgetType
): Promise<{ supported: boolean; requested: boolean }> {
  if (!isNativeApp()) return { supported: false, requested: false };
  try {
    return await AnvilWidgets.requestPinWidget({ type });
  } catch {
    return { supported: false, requested: false };
  }
}

export async function consumePendingWidgetAction(): Promise<AndroidWidgetAction | null> {
  let action: string | null | undefined;
  if (typeof window !== "undefined") {
    action = window.__pendingAnvilWidgetAction;
    delete window.__pendingAnvilWidgetAction;
  }
  if (!isNativeApp()) return null;
  try {
    // The app keeps its own copy: taking only one would run the same tap again later
    action = (await AnvilWidgets.getPendingWidgetAction())?.action ?? action;
  } catch {
    // ignore on older APK versions
  }
  return action && isValidAction(action) ? action : null;
}

function isValidAction(val: string): val is AndroidWidgetAction {
  return (
    val === "open_workout" ||
    val === "open_nutrition" ||
    val === "start_workout" ||
    val === "quick_food" ||
    val === "add_water" ||
    val.startsWith("start_routine:") ||
    val === "open_notifications"
  );
}
