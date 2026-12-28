import { useEffect, useState } from "react";

const WORKOUT_PREFS_KEY = "anvil_workout_ui_prefs";
const EVENT = "anvil-workout-prefs";

export interface WorkoutUiPrefs {
  keepAwake: boolean;
  showPlateCalc: boolean;
  /** RPE / RIR column on set rows. Off by default. */
  showRpe: boolean;
  /** The set being done is a large card with big buttons; off keeps it a normal row. */
  bigSet: boolean;
  /** The streak screen after a workout. */
  showStreak: boolean;
  /** Next target and weight to beat while training. */
  showTargets: boolean;
  /** Lifts without progress: while training, on the exercise page and in Statistics. */
  showPlateaus: boolean;
}

export const DEFAULT_WORKOUT_PREFS: WorkoutUiPrefs = {
  keepAwake: true,
  showPlateCalc: true,
  showRpe: false,
  bigSet: true,
  showStreak: true,
  showTargets: true,
  showPlateaus: true,
};

export function loadWorkoutPrefs(): WorkoutUiPrefs {
  try {
    const raw = localStorage.getItem(WORKOUT_PREFS_KEY);
    if (!raw) return DEFAULT_WORKOUT_PREFS;
    const parsed = JSON.parse(raw);
    return {
      keepAwake: typeof parsed.keepAwake === "boolean" ? parsed.keepAwake : true,
      showPlateCalc: typeof parsed.showPlateCalc === "boolean" ? parsed.showPlateCalc : true,
      showRpe: typeof parsed.showRpe === "boolean" ? parsed.showRpe : false,
      bigSet: typeof parsed.bigSet === "boolean" ? parsed.bigSet : true,
      showStreak: typeof parsed.showStreak === "boolean" ? parsed.showStreak : true,
      showTargets: typeof parsed.showTargets === "boolean" ? parsed.showTargets : true,
      showPlateaus: typeof parsed.showPlateaus === "boolean" ? parsed.showPlateaus : true,
    };
  } catch {
    return DEFAULT_WORKOUT_PREFS;
  }
}

export function saveWorkoutPrefs(prefs: WorkoutUiPrefs) {
  try {
    localStorage.setItem(WORKOUT_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage quota errors
  }
  window.dispatchEvent(new Event(EVENT));
}

/** Shared, live-synced workout UI preferences (sheet, routine builder, settings). */
export function useWorkoutPrefs() {
  const [prefs, setPrefs] = useState<WorkoutUiPrefs>(() => loadWorkoutPrefs());
  useEffect(() => {
    const sync = () => setPrefs(loadWorkoutPrefs());
    window.addEventListener(EVENT, sync);
    return () => window.removeEventListener(EVENT, sync);
  }, []);
  const update = <K extends keyof WorkoutUiPrefs>(key: K, val: WorkoutUiPrefs[K]) => {
    saveWorkoutPrefs({ ...loadWorkoutPrefs(), [key]: val });
  };
  return { prefs, update };
}
