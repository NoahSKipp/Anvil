import { useState } from "react";
import { Settings2, Snowflake } from "lucide-react";
import { breakLabel, useMyBreak } from "../../lib/breaks";
import { skipSlot } from "../../lib/rotation";
import type { Routine } from "../../lib/types";
import { useActiveWorkoutStore } from "../../stores/active-workout-store";
import { useAuthStore } from "../../stores/auth-store";
import { Button, Card, Skeleton, cn, useToast } from "../ui/primitives";
import { WEEK_INFO } from "../../lib/block";
import { WeekBars } from "./WeekPicker";
import { RotationSetupModal } from "./RotationSetupModal";
import { useRotation } from "./useRotation";

function counted(routine: Routine): string {
  const exercises = routine.exercises.length;
  const sets = routine.exercises.reduce((sum, e) => sum + e.sets.length, 0);
  return `${exercises} exercise${exercises === 1 ? "" : "s"} · ${sets} set${sets === 1 ? "" : "s"}`;
}

/** "Next up" from the user's routine rotation. Empty until a rotation is set up. */
export function RotationCard({ className, compact = false }: { className?: string; compact?: boolean }) {
  const { rotation, state, week, routines, routineById, today } = useRotation();
  const startWorkout = useActiveWorkoutStore((s) => s.startWorkout);
  const hasActive = useActiveWorkoutStore((s) => Boolean(s.workout));
  const updatePreferences = useAuthStore((s) => s.updatePreferences);
  const { toast } = useToast();
  const [setupOpen, setSetupOpen] = useState(false);
  const resting = useMyBreak().data?.break;

  const setup = <RotationSetupModal open={setupOpen} onOpenChange={setSetupOpen} routines={routines} current={rotation} week={week} />;

  if (!rotation) {
    return (
      <Card className={cn("p-4", className)}>
        <div className="text-xs text-ink-muted">Next up</div>
        <div className="mt-1 text-base font-semibold text-ink">Plan your training week</div>
        <p className="mt-0.5 text-sm text-ink-faint">Pick routines or a folder and add rest days. This card then shows what is next.</p>
        <Button size="sm" variant="secondary" className="mt-3" onClick={() => setSetupOpen(true)}>
          Set up rotation
        </Button>
        {setup}
      </Card>
    );
  }

  if (!state) return <Skeleton className="h-28 w-full rounded-2xl" />;

  const cur = state.currentRoutineId ? routineById.get(state.currentRoutineId) : null;
  const nxt = state.nextRoutineId ? routineById.get(state.nextRoutineId) : null;
  const nextLabel = state.nextIsRest ? "Rest day" : nxt?.name ?? "Deleted routine";

  const persist = async (next: typeof rotation) => {
    try {
      await updatePreferences({ routine_rotation: next });
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not update the rotation", "error");
    }
  };

  const start = async () => {
    if (!cur) return;
    try {
      await startWorkout({ routineId: cur.id });
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not start the workout", "error");
    }
  };

  // What the headline shows
  const total = rotation.slots.length;
  const position = `Day ${state.currentIndex + 1} of ${total}`;
  let eyebrow = "Next up";
  let title = "";
  let detail = "";
  let canStart = false;
  if (state.doneToday) {
    eyebrow = "Done for today";
    // Today's workout has already moved the plan on: the current slot is what comes next
    title = state.isRest ? "Rest day" : cur?.name ?? "Deleted routine";
    detail = state.isRest ? "Up next, tomorrow" : "Up next";
  } else if (state.isRest) {
    eyebrow = "Today";
    title = "Rest day";
    detail = `Next: ${nextLabel}`;
  } else {
    title = cur?.name ?? "Deleted routine";
    detail = cur ? counted(cur) : "This routine was deleted. Edit the rotation.";
    if (state.resetToday) detail = `Rotation restarted. ${detail}`;
    canStart = Boolean(cur);
  }

  return (
    <Card className={cn("p-4", className)}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-ink-muted">
          {eyebrow} <span className="text-ink-faint">· {position}</span>
        </span>
        <button type="button" aria-label="Edit rotation" onClick={() => setSetupOpen(true)} className="-m-1 p-1 text-ink-faint hover:text-ink cursor-pointer">
          <Settings2 className="w-4 h-4" />
        </button>
      </div>

      {resting?.status === "active" && (
        <div className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-water">
          <Snowflake className="h-3.5 w-3.5 shrink-0" /> {breakLabel(resting)}
        </div>
      )}
      <div className="mt-1 text-lg font-semibold leading-snug text-ink">{title}</div>
      <div className="mt-0.5 text-sm text-ink-faint">{detail}</div>

      {week && rotation.block && (
        <button type="button" onClick={() => setSetupOpen(true)} className="mt-3 block w-full text-left cursor-pointer">
          <WeekBars weeks={rotation.block.weeks} current={week.week} className="h-6" />
          <span className="mt-1.5 flex justify-between gap-3 text-sm">
            <span className="font-semibold text-ink">
              Week {week.week + 1} of {week.of}: {WEEK_INFO[week.kind].name}
            </span>
            <span className="text-ink-muted tabular-nums">
              {week.done} of {week.perWeek} done
            </span>
          </span>
          <span className="block text-sm text-ink-muted">{WEEK_INFO[week.kind].sets}</span>
        </button>
      )}

      <div className="mt-3 flex items-center gap-2">
        {canStart && (
          <Button className="flex-1" onClick={start} disabled={hasActive}>
            {hasActive ? "Workout in progress" : "Start workout"}
          </Button>
        )}
        {!compact || !canStart ? (
          <button
            type="button"
            onClick={() => void persist(skipSlot(rotation, state, today))}
            className={cn("text-sm text-ink-muted hover:text-ink cursor-pointer", canStart ? "px-3 py-2" : "")}
          >
            Skip
          </button>
        ) : null}
      </div>
      {setup}
    </Card>
  );
}
