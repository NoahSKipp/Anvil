import type { HeartRateSample, PreviousSet, Routine, Workout } from "../types";
import { deviceTimeZone } from "../local-day";

/** Builds the workout the server would open, for starting without a connection. */
export function workoutFromRoutine(id: string, title: string | undefined, routine: Routine | undefined, previous: PreviousSet[][]): Workout {
  return {
    id,
    routine_id: routine?.id ?? null,
    routine_name: routine?.name ?? null,
    title: title?.trim() || routine?.name || "New Workout",
    description: null,
    status: "in_progress",
    start_time: new Date().toISOString(),
    end_time: null,
    time_zone: deviceTimeZone(),
    duration_seconds: 0,
    total_volume_kg: 0,
    total_sets: 0,
    personal_records: [],
    exercises: (routine?.exercises ?? []).map((ex, i) => ({
      ...ex,
      id: undefined,
      order_index: i,
      // Routine notes are private cues, workout notes are shown on the post
      notes: null,
      previous_sets: previous[i] ?? [],
      sets: ex.sets.map((s, j) => ({
        set_index: j,
        set_type: s.set_type,
        weight_kg: s.target_weight_kg,
        reps: s.target_reps ?? s.target_reps_min ?? null,
        distance_km: s.target_distance_km ?? null,
        duration_seconds: s.target_duration_seconds ?? null,
        rpe: s.target_rpe,
        is_completed: false,
      })),
    })),
  };
}

/** How a finished workout looks until the server has worked out records and the rest. */
export function finishedLocally(
  w: Workout,
  seconds: number,
  endTime: string,
  extra: { samples: HeartRateSample[]; activeCalories: number; deviceName: string | null; gym?: string | null }
): Workout {
  const done = w.exercises.flatMap((ex) => ex.sets.filter((s) => s.is_completed).map((s) => ({ s, ex })));
  const volume = done.reduce(
    (sum, { s, ex }) =>
      s.set_type === "warmup" || ex.tracking_type !== "weight_reps" ? sum : sum + (s.weight_kg ?? 0) * (s.reps ?? 0),
    0
  );
  const bpm = extra.samples.map((s) => s.bpm);
  return {
    ...w,
    status: "completed",
    end_time: endTime,
    duration_seconds: seconds,
    total_volume_kg: Math.round(volume * 100) / 100,
    total_sets: done.length,
    avg_heart_rate_bpm: bpm.length ? Math.round(bpm.reduce((a, b) => a + b, 0) / bpm.length) : null,
    max_heart_rate_bpm: bpm.length ? Math.max(...bpm) : null,
    min_heart_rate_bpm: bpm.length ? Math.min(...bpm) : null,
    active_calories_kcal: extra.activeCalories > 0 ? Math.round(extra.activeCalories) : null,
    wear_device_name: extra.deviceName,
    gym: extra.gym ?? null,
    heart_rate_samples: extra.samples,
    waiting: true,
  };
}
