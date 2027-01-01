import { alertRestOver } from "./audio";
import { playRestSound } from "./rest-sound";
import { phoneAlerts } from "./workout-notification";
import { useActiveWorkoutStore } from "../stores/active-workout-store";
import { useAuthStore } from "../stores/auth-store";

/** Sounds and ends the rest timer, whether or not the workout is on screen. */
export function initRestAlert(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let watching: number | null = null;

  const end = (endsAt: number) => {
    const s = useActiveWorkoutStore.getState();
    if (s.restTimer?.endsAt === endsAt) s.clearRestTimer();
  };

  const over = (endsAt: number) => {
    const late = Date.now() - endsAt;
    if (late < -50) {
      timer = setTimeout(() => over(endsAt), -late);
      return;
    }
    if (document.hidden && phoneAlerts()) {
      // The phone's notification rings. Ending the timer now could still call that off.
      const back = () => {
        if (document.hidden) return;
        document.removeEventListener("visibilitychange", back);
        end(endsAt);
      };
      document.addEventListener("visibilitychange", back);
      return;
    }
    // Found expired when the app is opened again: nothing to ring for any more
    if (late > 3000) return end(endsAt);
    alertRestOver();
    if (useAuthStore.getState().user?.rest_timer_sound ?? true) void playRestSound();
    timer = setTimeout(() => end(endsAt), 800);
  };

  const arm = () => {
    const endsAt = useActiveWorkoutStore.getState().restTimer?.endsAt ?? null;
    if (endsAt === watching) return;
    watching = endsAt;
    clearTimeout(timer);
    if (endsAt !== null) timer = setTimeout(() => over(endsAt), Math.max(0, endsAt - Date.now()));
  };
  arm();
  const stop = useActiveWorkoutStore.subscribe(arm);
  const stopSets = initSetAlert();
  return () => {
    stop();
    stopSets();
    clearTimeout(timer);
  };
}

/** Rings when a timed set is over and logs it, also when the time ran out while the app was away. */
function initSetAlert(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let watching: number | null = null;

  const over = (endsAt: number) => {
    const s = useActiveWorkoutStore.getState();
    if (s.setTimer?.endsAt !== endsAt) return;
    const late = Date.now() - endsAt;
    if (late < -50) {
      timer = setTimeout(() => over(endsAt), -late);
      return;
    }
    if (late < 3000) {
      alertRestOver();
      if (useAuthStore.getState().user?.rest_timer_sound ?? true) void playRestSound();
    }
    s.endSetTimer(s.setTimer.totalSeconds);
  };

  const arm = () => {
    const endsAt = useActiveWorkoutStore.getState().setTimer?.endsAt ?? null;
    if (endsAt === watching) return;
    watching = endsAt;
    clearTimeout(timer);
    if (endsAt !== null) timer = setTimeout(() => over(endsAt), Math.max(0, endsAt - Date.now()));
  };
  arm();
  const stop = useActiveWorkoutStore.subscribe(arm);
  return () => {
    stop();
    clearTimeout(timer);
  };
}
