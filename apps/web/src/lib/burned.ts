import { HEALTH_APP } from "./platform";
import type { DayNutrition } from "./types";

export interface BurnedLine {
  kcal: number;
  label: string;
  note: string;
}

type Burned = Pick<
  DayNutrition,
  "burned_calories_kcal" | "goal_follows_burn" | "active_calories_kcal" | "active_estimated" | "total_burned_kcal" | "workout_burned_kcal" | "health_synced"
>;

/** What the day says about burned calories: everything if the watch tells, else the best there is. Null when nothing is connected. */
export function burnedOn(day: Burned): BurnedLine | null {
  const active = Math.round(day.active_calories_kcal ?? day.burned_calories_kcal ?? 0);
  const total = Math.round(day.total_burned_kcal ?? 0);
  const goal = goalNote(day);
  // A total below the active calories only covers a part of the day
  if (total > active) {
    const part = active > 0 ? `${day.active_estimated ? "about " : ""}${active.toLocaleString()} active` : "Total, also at rest";
    if (day.goal_follows_burn === "needs_profile") return { kcal: total, label: "kcal burned", note: "To adjust your goal, add your details in Settings" };
    return { kcal: total, label: "kcal burned", note: goal ? `${part}\n${goal}` : part };
  }
  if (active > 0) return { kcal: active, label: "active kcal burned", note: goal };
  if (day.workout_burned_kcal) return { kcal: Math.round(day.workout_burned_kcal), label: "kcal burned", note: "In your workouts" };
  if (day.health_synced) return { kcal: 0, label: "kcal burned", note: `${HEALTH_APP}: none yet` };
  return null;
}

function goalNote(day: Burned): string {
  const moved = Math.round(day.burned_calories_kcal ?? 0);
  if (moved) return `Goal ${moved > 0 ? "+" : "−"}${Math.abs(moved).toLocaleString()}`;
  return day.goal_follows_burn === "on" ? "Goal unchanged" : "";
}
