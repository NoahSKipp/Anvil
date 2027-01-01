import { ApiError, apiGet } from "./api";
import { blockState, type BlockState } from "./block";
import { OfflineError } from "./offline/connection";
import { workoutStartDay } from "./local-day";
import type { RoutineRotation, Workout } from "./types";

/** The day a rotation and its weeks are counted from. */
export const countedFrom = (r: RoutineRotation) => (r.block && r.block.start_date < r.anchor_date ? r.block.start_date : r.anchor_date);

/** Days with a finished workout since `from`. */
export async function trainedDays(from: string): Promise<string[]> {
  try {
    return (await apiGet<{ days: string[] }>(`/api/v1/workouts/days?from=${from}`)).days;
  } catch (err) {
    if (!(err instanceof ApiError) && !(err instanceof OfflineError)) throw err;
    // A server before 0.67, or no connection
    const { workouts } = await apiGet<{ workouts: Workout[] }>("/api/v1/workouts?limit=60");
    return workouts.filter((w) => w.status === "completed").map((w) => workoutStartDay(w));
  }
}

/** The week of the plan this routine belongs to right now. */
export async function weekOfRoutine(rotation: RoutineRotation | null | undefined, routineId: string): Promise<BlockState | null> {
  if (!rotation?.block || !rotation.slots.some((s) => s.routine_id === routineId)) return null;
  try {
    return blockState(rotation.block, new Set(await trainedDays(countedFrom(rotation))));
  } catch {
    return null;
  }
}
