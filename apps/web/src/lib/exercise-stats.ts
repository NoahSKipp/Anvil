import type { TrackingType } from "@anvil/shared";

export interface StatSet {
  set_type: string;
  weight_kg: number | null;
  reps: number | null;
  distance_km: number | null;
  duration_seconds: number | null;
  is_completed: boolean;
  estimated_1rm_kg?: number | null;
  set_volume_kg?: number | null;
}
export interface StatSession {
  workout_id: string;
  performed_at: string;
  sets: StatSet[];
}

export type Metric = "weight" | "one_rm" | "set_volume" | "session_volume" | "reps" | "session_reps" | "duration" | "session_duration" | "distance";

export const METRIC_LABEL: Record<Metric, string> = {
  weight: "Heaviest weight",
  one_rm: "One-rep max",
  set_volume: "Best set volume",
  session_volume: "Session volume",
  reps: "Most reps",
  session_reps: "Session reps",
  duration: "Longest set",
  session_duration: "Session time",
  distance: "Longest distance",
};

/** What is worth showing for an exercise, most telling first. */
export function metricsFor(tracking: TrackingType, sessions: StatSession[]): Metric[] {
  if (tracking === "duration") return ["duration", "session_duration"];
  if (tracking === "distance_duration") return ["distance", "duration"];
  // Here the weight is the help of the machine, so more of it is no record
  if (tracking === "assisted_bodyweight") return ["reps", "session_reps"];
  const loaded: Metric[] = ["weight", "one_rm", "set_volume", "session_volume"];
  if (tracking === "bodyweight_reps") {
    const weighted = sessions.some((s) => s.sets.some((x) => (x.weight_kg ?? 0) > 0));
    return ["reps", "session_reps", ...(weighted ? loaded.slice(0, 2) : [])];
  }
  return [...loaded, "session_reps"];
}

const ofSet: Partial<Record<Metric, (s: StatSet) => number>> = {
  weight: (s) => (s.reps ? s.weight_kg ?? 0 : 0),
  one_rm: (s) => s.estimated_1rm_kg ?? 0,
  set_volume: (s) => s.set_volume_kg ?? 0,
  reps: (s) => s.reps ?? 0,
  duration: (s) => s.duration_seconds ?? 0,
  distance: (s) => s.distance_km ?? 0,
};
const ofSession: Partial<Record<Metric, (s: StatSet) => number>> = {
  session_volume: (s) => s.set_volume_kg ?? 0,
  session_reps: (s) => s.reps ?? 0,
  session_duration: (s) => s.duration_seconds ?? 0,
};

const counted = (s: StatSession) => s.sets.filter((x) => x.is_completed && x.set_type !== "warmup");

/** The value of one session, and the set behind it where there is one. Null when nothing was logged. */
export function sessionValue(session: StatSession, metric: Metric): { value: number; set: StatSet | null } | null {
  const sets = counted(session);
  const sum = ofSession[metric];
  if (sum) {
    const value = sets.reduce((a, s) => a + sum(s), 0);
    return value > 0 ? { value, set: null } : null;
  }
  const read = ofSet[metric]!;
  let best: { value: number; set: StatSet } | null = null;
  for (const set of sets) {
    const value = read(set);
    if (value > 0 && (!best || value > best.value || (value === best.value && (set.reps ?? 0) > (best.set.reps ?? 0)))) best = { value, set };
  }
  return best;
}

export interface Best {
  metric: Metric;
  value: number;
  set: StatSet | null;
  at: string;
  workout_id: string;
}

/** The best per metric, on the first day it was reached. */
export function bests(sessions: StatSession[], metrics: Metric[], since?: number): Best[] {
  const oldestFirst = [...sessions].sort((a, b) => Date.parse(a.performed_at) - Date.parse(b.performed_at));
  return metrics.flatMap((metric) => {
    let best: Best | null = null;
    for (const s of oldestFirst) {
      if (since !== undefined && Date.parse(s.performed_at) < since) continue;
      const v = sessionValue(s, metric);
      if (v && (!best || v.value > best.value)) best = { metric, ...v, at: s.performed_at, workout_id: s.workout_id };
    }
    return best ? [best] : [];
  });
}

/** What to lift to get past the next person up: their name and how much is missing. */
export function nextUp<T extends { is_me: boolean; value: number }>(entries: T[]): { entry: T; gap: number } | null {
  const me = entries.find((e) => e.is_me);
  if (!me) return null;
  const above = entries.filter((e) => e.value > me.value);
  const entry = above[above.length - 1];
  return entry ? { entry, gap: entry.value - me.value } : null;
}
