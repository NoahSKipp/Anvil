import type { PreviousSet, RoutineRotation, TrainingBlock, Workout, WorkoutSet } from "./types";

/**
 * A plan over several weeks on top of the rotation. A week is over when its workouts are done, not
 * when Sunday comes, so a missed day or a holiday never skips training. After the last week the
 * plan starts again.
 */
export type WeekKind = "groove" | "build" | "push" | "easy";

export const WEEKS: Record<TrainingBlock["weeks"], WeekKind[]> = {
  4: ["groove", "build", "push", "easy"],
  6: ["groove", "build", "build", "push", "push", "easy"],
  8: ["groove", "groove", "build", "build", "build", "push", "push", "easy"],
};

export const WEEK_INFO: Record<WeekKind, { name: string; sets: string; effort: string }> = {
  groove: { name: "Groove", sets: "Your routines as written", effort: "Stop with about 3 reps left" },
  build: { name: "Build", sets: "One more set on your first two lifts", effort: "Stop with about 2 reps left" },
  push: { name: "Push", sets: "One more set on your first four lifts", effort: "Stop with about 1 rep left" },
  easy: { name: "Easy", sets: "Half the sets, same weights", effort: "Stop early, this week is for recovery" },
};

export interface BlockState {
  kind: WeekKind;
  /** From 0 */
  week: number;
  of: number;
  /** Workouts already done this week */
  done: number;
  perWeek: number;
  round: number;
}

export function blockState(block: TrainingBlock, trainedDates: Set<string>): BlockState {
  const kinds = WEEKS[block.weeks];
  let n = 0;
  for (const d of trainedDates) if (d >= block.start_date) n++;
  const total = block.start_week + Math.floor(n / block.per_week);
  const week = total % kinds.length;
  return { kind: kinds[week], week, of: kinds.length, done: n % block.per_week, perWeek: block.per_week, round: Math.floor(total / kinds.length) + 1 };
}

/** How many workouts a week a cycle comes to. */
export function perWeekOf(slots: RoutineRotation["slots"]): number {
  const work = slots.filter((s) => s.routine_id !== null).length;
  // Without rest days in the cycle nobody trains every single day
  if (work === slots.length) return Math.min(5, Math.max(3, work));
  return Math.min(7, Math.max(1, Math.round((work / slots.length) * 7)));
}

const addOne = (sets: WorkoutSet[]): WorkoutSet[] => {
  const last = sets.at(-1);
  if (!last || last.set_type === "warmup") return sets;
  return [...sets, { ...last, id: undefined, clientId: undefined, set_index: sets.length, set_type: "normal" }];
};

const half = (sets: WorkoutSet[]): WorkoutSet[] => {
  const keep = Math.ceil(sets.filter((s) => s.set_type !== "warmup").length / 2);
  let n = 0;
  return sets.filter((s) => s.set_type === "warmup" || ++n <= keep).map((s, i) => ({ ...s, set_index: i }));
};

/** The routine as it is done in this week. */
export function forWeek(w: Workout, state: BlockState): Workout {
  const more = state.kind === "build" ? 2 : state.kind === "push" ? 4 : 0;
  return {
    ...w,
    block_week: { kind: state.kind, week: state.week, of: state.of },
    exercises: w.exercises.map((ex, i) => ({ ...ex, sets: state.kind === "easy" ? half(ex.sets) : i < more ? addOne(ex.sets) : ex.sets })),
  };
}

/** Previous sets lined up again after warm-up sets were put in front. */
export function alignPrevious(previous: PreviousSet[], sets: WorkoutSet[]): PreviousSet[] {
  const lead = (list: Array<{ set_type: string }>) => {
    const n = list.findIndex((s) => s.set_type !== "warmup");
    return n < 0 ? list.length : n;
  };
  const had = lead(previous);
  const now = lead(sets);
  const blank = (i: number): PreviousSet => ({ set_index: i, set_type: "warmup", weight_kg: null, reps: null, distance_km: null, duration_seconds: null, rpe: null });
  return [...Array.from({ length: now }, (_, i) => (i < had ? previous[i] : blank(i))), ...previous.slice(had)];
}
