import { HEALTH_APP } from "./platform";
import type { DayNutrition } from "./types";

export interface BurnedLine {
  kcal: number;
  label: string;
  note: string;
}

type Burned = Pick<
  DayNutrition,
  "burned_calories_kcal" | "active_calories_kcal" | "active_estimated" | "total_burned_kcal" | "workout_burned_kcal" | "health_synced"
>;

/** What the day says about burned calories, from the best number there is. Null when nothing is connected. */
export function burnedOn(day: Burned): BurnedLine | null {
  const active = Math.round(day.active_calories_kcal ?? day.burned_calories_kcal ?? 0);
  if (active > 0) {
    const inGoal = Boolean(day.burned_calories_kcal);
    const note = day.active_estimated
      ? inGoal ? "Estimate, in your goal" : "Estimate, not in goal"
      : inGoal ? "Added to your goal" : "Not added to your goal";
    return { kcal: active, label: "kcal burned", note };
  }
  if (day.workout_burned_kcal) return { kcal: Math.round(day.workout_burned_kcal), label: "kcal burned", note: "In your workouts" };
  // Never offered as extra food: the goal already covers what the body needs at rest
  if (day.total_burned_kcal) return { kcal: Math.round(day.total_burned_kcal), label: "kcal burned", note: "Total, also at rest" };
  if (day.health_synced) return { kcal: 0, label: "kcal burned", note: `${HEALTH_APP}: none yet` };
  return null;
}
