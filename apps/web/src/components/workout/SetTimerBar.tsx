import { useEffect, useState } from "react";
import { formatDuration } from "@anvil/shared";
import { haptic } from "../../lib/haptics";
import { useActiveWorkoutStore } from "../../stores/active-workout-store";
import { Button } from "../ui/primitives";

/** Countdown of a plank or another timed set. lib/rest-alert.ts rings and logs the set at the end. */
export function SetTimerBar() {
  const timer = useActiveWorkoutStore((s) => s.setTimer);
  const end = useActiveWorkoutStore((s) => s.endSetTimer);
  const [now, setNow] = useState(() => Date.now());
  const startsAt = timer?.startsAt ?? 0;
  const running = timer !== null && now >= startsAt;

  useEffect(() => {
    if (!startsAt) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(id);
  }, [startsAt]);
  useEffect(() => {
    if (running) haptic("success");
  }, [running]);

  if (!timer) return null;
  const left = Math.max(0, Math.ceil((running ? timer.endsAt - now : startsAt - now) / 1000));
  const held = Math.floor((now - startsAt) / 1000);
  const share = running ? Math.min(1, (now - startsAt) / (timer.totalSeconds * 1000)) : 0;

  return (
    <div className="animate-fade-up shrink-0 bg-surface px-4 py-4 safe-pb">
      <div className="text-sm text-ink-muted">{running ? timer.exerciseName : `Get ready: ${timer.exerciseName}`}</div>
      <div className="mb-3 flex items-end justify-between gap-3">
        <div role="timer" className={`font-stat text-8xl font-bold leading-[0.9] ${running ? "text-ink" : "text-ink-muted"}`}>
          {running && timer.totalSeconds >= 60 ? formatDuration(left).replace(/^0/, "") : left}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <Button variant="secondary" onClick={() => end()}>
            Cancel
          </Button>
          {running && held > 0 && <Button onClick={() => end(held)}>Stop at {held} s</Button>}
        </div>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-sm bg-ink/10">
        <div className="h-full bg-accent" style={{ width: `${share * 100}%` }} />
      </div>
    </div>
  );
}
