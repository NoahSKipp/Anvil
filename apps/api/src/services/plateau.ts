import { and, eq, gte, isNotNull } from "drizzle-orm";
import { addDaysIsoDate, epley1RM } from "@anvil/shared";
import { getDb } from "../db/client.js";
import { bodyMetrics, exercises, healthConnectDaily, nutritionLogs, workoutExercises, workoutSets, workouts } from "../db/schema.js";
import { listBreaks, onBreak } from "./breaks.js";
import { userToday } from "./local-day.js";

/**
 * Finds lifts that have stopped getting stronger, and what in the user's own log could explain it.
 *
 * The same person's tested max differs by about 4 % between two days (Grgic et al. 2020, median
 * CV 4.2 %), and trained lifters gain well under 1 % a month. A few flat sessions therefore prove
 * nothing: it takes at least six sessions over six weeks without a new best and without a rising
 * trend. The advice itself, with its sources, is worded in the app (lib/plateau.ts).
 */

const DAY_MS = 86_400_000;
const WEEK_MS = 7 * DAY_MS;
/** After a longer pause the count starts again: being below an old best is normal then. */
const GAP_MS = 21 * DAY_MS;
const HISTORY_DAYS = 182;
const FLAT_WEEKS = 6;
const FLAT_SESSIONS = 6;
/** Estimates from longer sets are too rough. */
const MAX_REPS = 15;

export interface TrendSession {
  at: number;
  e1rm: number;
}

export interface Trend {
  status: "flat" | "declining";
  weeks: number;
  sessions: number;
  best_kg: number;
  best_at: number;
  /** Change along the fitted line since the best, in percent */
  change_pct: number;
}

/** Oldest session first. Null when the lift goes up, or when it is too early to tell. */
export function strengthTrend(all: TrendSession[], now = Date.now()): Trend | null {
  let start = 0;
  all.forEach((s, i) => {
    if (i > 0 && s.at - all[i - 1].at > GAP_MS) start = i;
  });
  const run = all.slice(start);
  const last = run[run.length - 1];
  if (!last || now - last.at > GAP_MS) return null;

  // The last session that was clearly better than everything before it
  let best = run[0];
  let from = 0;
  run.forEach((s, i) => {
    if (s.e1rm > best.e1rm * 1.01) {
      best = s;
      from = i;
    }
  });
  const since = run.slice(from + 1);
  const weeks = Math.floor((last.at - best.at) / WEEK_MS);
  if (since.length < FLAT_SESSIONS || weeks < FLAT_WEEKS) return null;

  // One lucky day must not hide steady progress after it
  const mid = since.reduce((n, s) => n + s.at, 0) / since.length;
  const mean = since.reduce((n, s) => n + s.e1rm, 0) / since.length;
  const spread = since.reduce((n, s) => n + (s.at - mid) ** 2, 0);
  const slope = spread === 0 ? 0 : since.reduce((n, s) => n + (s.at - mid) * (s.e1rm - mean), 0) / spread;
  const change = ((slope * (last.at - since[0].at)) / mean) * 100;
  if (change >= 2) return null;

  return {
    status: change <= -5 ? "declining" : "flat",
    weeks,
    sessions: since.length,
    best_kg: Math.round(best.e1rm * 10) / 10,
    best_at: best.at,
    change_pct: Math.round(change * 10) / 10,
  };
}

const median = (list: number[]) => {
  const s = [...list].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};
const average = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;

export type PlateauSignId = "rest" | "frequency" | "sets" | "load" | "easy" | "hard" | "sleep" | "protein" | "weight_loss";
export interface PlateauSign {
  id: PlateauSignId;
  value: number;
}

const SMALL_MUSCLES = new Set(["biceps", "triceps", "calves", "forearms", "abs", "obliques", "traps", "adductors", "abductors"]);

async function loadSets(userId: string, since: Date) {
  return getDb()
    .select({
      workoutId: workouts.id,
      startTime: workouts.startTime,
      weId: workoutExercises.id,
      supersetId: workoutExercises.supersetId,
      exerciseId: exercises.id,
      name: exercises.name,
      muscle: exercises.primaryMuscle,
      secondary: exercises.secondaryMuscles,
      equipment: exercises.equipment,
      tracking: exercises.trackingType,
      setType: workoutSets.setType,
      weightKg: workoutSets.weightKg,
      reps: workoutSets.reps,
      rpe: workoutSets.rpe,
      completedAt: workoutSets.completedAt,
    })
    .from(workoutSets)
    .innerJoin(workoutExercises, eq(workoutSets.workoutExerciseId, workoutExercises.id))
    .innerJoin(workouts, eq(workoutExercises.workoutId, workouts.id))
    .innerJoin(exercises, eq(workoutExercises.exerciseId, exercises.id))
    .where(
      and(
        eq(workouts.userId, userId),
        eq(workouts.status, "completed"),
        gte(workouts.startTime, since),
        eq(workoutSets.isCompleted, true)
      )
    )
    .orderBy(workouts.startTime, workoutSets.setIndex);
}
type SetRow = Awaited<ReturnType<typeof loadSets>>[number];

/** What the training after the last best (`since`) looks like for one lift. */
function trainingSigns(rows: SetRow[], mine: SetRow[], since: number, now: number): PlateauSign[] {
  const signs: PlateauSign[] = [];
  const recent = mine.filter((s) => s.startTime.getTime() > since);
  const weeks = (now - since) / WEEK_MS;
  const { muscle, equipment } = mine[0];

  // Time from one finished set to the next: the rest plus the set itself
  const gaps: number[] = [];
  const times = new Map<string, number[]>();
  for (const s of recent) {
    if (s.completedAt && s.supersetId === null) times.set(s.weId, [...(times.get(s.weId) ?? []), s.completedAt.getTime()]);
  }
  for (const list of times.values()) {
    list.sort((a, b) => a - b);
    // Under 20 seconds the sets were ticked off together afterwards
    for (let i = 1; i < list.length; i++) {
      const gap = (list[i] - list[i - 1]) / 1000;
      if (gap >= 20 && gap <= 900) gaps.push(gap);
    }
  }
  if (gaps.length >= 8 && median(gaps) < 120) signs.push({ id: "rest", value: Math.round(median(gaps)) });

  const perWeek = new Set(recent.map((s) => s.workoutId)).size / weeks;
  if (perWeek < 1.5) signs.push({ id: "frequency", value: Math.round(perWeek * 10) / 10 });

  const sets =
    rows
      .filter((s) => s.startTime.getTime() > since && s.setType !== "warmup")
      .reduce((n, s) => n + (s.muscle === muscle ? 1 : s.secondary.includes(muscle) ? 0.5 : 0), 0) / weeks;
  if (sets < 10) signs.push({ id: "sets", value: Math.round(sets) });

  const reps = median(recent.map((s) => s.reps!));
  if (reps > 8 && !SMALL_MUSCLES.has(muscle) && ["barbell", "dumbbell", "smith_machine"].includes(equipment)) {
    signs.push({ id: "load", value: Math.round(reps) });
  }

  const rpes = recent.flatMap((s) => (s.rpe === null ? [] : [s.rpe]));
  if (rpes.length >= 6) {
    const rpe = Math.round(average(rpes) * 10) / 10;
    if (rpe < 7) signs.push({ id: "easy", value: rpe });
    if (rpe >= 9.3) signs.push({ id: "hard", value: rpe });
  }
  return signs;
}

/** What sleep, food and body weight look like; only where enough was logged to say so. */
async function bodySigns(userId: string, today: string): Promise<PlateauSign[]> {
  const db = getDb();
  const from = addDaysIsoDate(today, -27);
  const [nights, food, weights] = await Promise.all([
    db
      .select({ minutes: healthConnectDaily.sleepMinutes })
      .from(healthConnectDaily)
      .where(and(eq(healthConnectDaily.userId, userId), gte(healthConnectDaily.recordedDate, from))),
    db
      .select({ day: nutritionLogs.loggedDate, slot: nutritionLogs.mealSlot, protein: nutritionLogs.proteinG })
      .from(nutritionLogs)
      .where(and(eq(nutritionLogs.userId, userId), gte(nutritionLogs.loggedDate, from))),
    db
      .select({ day: bodyMetrics.recordedDate, kg: bodyMetrics.weightKg })
      .from(bodyMetrics)
      .where(and(eq(bodyMetrics.userId, userId), isNotNull(bodyMetrics.weightKg), gte(bodyMetrics.recordedDate, addDaysIsoDate(today, -55))))
      .orderBy(bodyMetrics.recordedDate),
  ]);
  const signs: PlateauSign[] = [];

  const slept = nights.map((n) => n.minutes).filter((m) => m > 0);
  if (slept.length >= 10 && average(slept) <= 360) signs.push({ id: "sleep", value: Math.round(average(slept)) });

  const kg = weights.length ? weights[weights.length - 1].kg! : null;
  const days = new Map<string, { slots: Set<string>; protein: number }>();
  for (const f of food) {
    // Today is not over yet
    if (f.day >= today) continue;
    const day = days.get(f.day) ?? { slots: new Set<string>(), protein: 0 };
    day.slots.add(f.slot);
    day.protein += f.protein;
    days.set(f.day, day);
  }
  // A day with one meal was hardly logged in full
  const full = [...days.values()].filter((d) => d.slots.size >= 2);
  if (kg && full.length >= 10) {
    const perKg = average(full.map((d) => d.protein)) / kg;
    if (perKg < 1.5) signs.push({ id: "protein", value: Math.round(perKg * 10) / 10 });
  }

  if (weights.length >= 4) {
    const first = average(weights.slice(0, 2).map((w) => w.kg!));
    const last = average(weights.slice(-2).map((w) => w.kg!));
    const lost = ((first - last) / first) * 100;
    if (lost >= 2) signs.push({ id: "weight_loss", value: Math.round(lost * 10) / 10 });
  }
  return signs;
}

export interface Plateau extends Omit<Trend, "best_at"> {
  exercise_id: string;
  exercise_name: string;
  best_at: string;
  signs: PlateauSign[];
}

/** Lifts that stand still or go down, longest first. Nothing during time off. */
export async function findPlateaus(userId: string): Promise<Plateau[]> {
  const today = await userToday(userId);
  if (onBreak(await listBreaks(userId), today)) return [];
  const now = Date.now();
  const rows = await loadSets(userId, new Date(now - HISTORY_DAYS * DAY_MS));

  const byExercise = new Map<string, SetRow[]>();
  for (const s of rows) {
    if (s.tracking !== "weight_reps" || s.setType === "warmup" || !s.weightKg || !s.reps) continue;
    byExercise.set(s.exerciseId, [...(byExercise.get(s.exerciseId) ?? []), s]);
  }

  const found: Plateau[] = [];
  for (const mine of byExercise.values()) {
    const sessions = new Map<string, TrendSession>();
    for (const s of mine) {
      if (s.reps! > MAX_REPS) continue;
      const e1rm = epley1RM(s.weightKg!, s.reps!);
      const known = sessions.get(s.workoutId);
      if (!known || e1rm > known.e1rm) sessions.set(s.workoutId, { at: s.startTime.getTime(), e1rm });
    }
    const trend = strengthTrend([...sessions.values()], now);
    if (!trend) continue;
    found.push({
      ...trend,
      exercise_id: mine[0].exerciseId,
      exercise_name: mine[0].name,
      best_at: new Date(trend.best_at).toISOString(),
      signs: trainingSigns(rows, mine, trend.best_at, now),
    });
  }
  if (found.length === 0) return [];
  const body = await bodySigns(userId, today);
  return found.map((p) => ({ ...p, signs: [...p.signs, ...body] })).sort((a, b) => b.weeks - a.weeks);
}
