import { addDays, resolveRotation } from "./rotation";
import { workoutStartDay } from "./local-day";
import type { Routine, RoutineRotation, Workout } from "./types";

/** What the "Next up" widget shows on one day. */
export interface PlanDay {
  date: string;
  /** "unknown": the routine of this day was deleted */
  kind: "train" | "rest" | "done" | "unknown";
  routineId: string;
  name: string;
  exercises: number;
  sets: number;
  /** The first few exercises */
  preview: string;
  position: number;
  total: number;
  /** What follows. Empty for a rest day. */
  nextName: string;
}

export interface WeekTraining {
  /** The Monday it starts on */
  start: string;
  /** Training time in seconds, Monday to Sunday */
  seconds: number[];
  workouts: number;
}

/** The Monday of the week `day` is in. */
export function mondayOf(day: string): string {
  return addDays(day, -((new Date(`${day}T12:00:00`).getDay() + 6) % 7));
}

/**
 * The plan for today and the next days, as it goes without another workout. The widget picks its
 * day from it and so moves past rest days without the app being opened.
 */
export function planAhead(rotation: RoutineRotation | null, routines: Routine[], workouts: Workout[], today: string, days = 7): PlanDay[] {
  if (!rotation) return [];
  const trained = new Set(workouts.filter((w) => w.status === "completed").map(workoutStartDay));
  const byId = new Map(routines.map((r) => [r.id, r]));
  const nameOf = (id: string | null) => (id ? byId.get(id)?.name ?? "" : "");
  const plan: PlanDay[] = [];
  for (let i = 0; i < days; i++) {
    const date = addDays(today, i);
    const state = resolveRotation(rotation, trained, date);
    if (!state) return [];
    const routine = state.currentRoutineId ? byId.get(state.currentRoutineId) : undefined;
    plan.push({
      date,
      kind: state.doneToday ? "done" : state.isRest ? "rest" : routine ? "train" : "unknown",
      routineId: routine?.id ?? "",
      name: routine?.name ?? "",
      exercises: routine?.exercises.length ?? 0,
      sets: routine?.exercises.reduce((sum, e) => sum + e.sets.length, 0) ?? 0,
      preview: (routine?.exercises ?? []).slice(0, 4).map((e) => e.exercise_name).join(" · "),
      position: state.currentIndex + 1,
      total: rotation.slots.length,
      // Once today's workout is done the plan already stands on the day after it
      nextName: state.doneToday ? nameOf(state.currentRoutineId) : nameOf(state.nextRoutineId),
    });
  }
  return plan;
}

export function weekTraining(workouts: Workout[], today: string): WeekTraining {
  const start = mondayOf(today);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const week: WeekTraining = { start, seconds: days.map(() => 0), workouts: 0 };
  for (const w of workouts) {
    if (w.status !== "completed" || Number.isNaN(Date.parse(w.start_time))) continue;
    const at = days.indexOf(workoutStartDay(w));
    if (at < 0) continue;
    // A workout without a duration still counts as trained
    week.seconds[at] += Math.max(60, Number(w.duration_seconds ?? 0));
    week.workouts += 1;
  }
  return week;
}
