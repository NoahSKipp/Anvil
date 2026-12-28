import { useQuery } from "@tanstack/react-query";
import { addDaysIsoDate, formatDuration, formatWeight } from "@anvil/shared";
import { apiGet } from "../../lib/api";
import { workoutStartDay } from "../../lib/local-day";
import type { Workout } from "../../lib/types";
import { Card, Skeleton } from "../ui/primitives";

/** What was trained on a past day. */
export function DayWorkouts({ day, unit, onOpen }: { day: string; unit: "kg" | "lb"; onOpen: () => void }) {
  const { data, isPending } = useQuery({
    queryKey: ["workouts", "day", day],
    // The server filters by UTC, so ask for a day more on both sides
    queryFn: () => apiGet<{ workouts: Workout[] }>(`/api/v1/workouts?from=${addDaysIsoDate(day, -1)}&to=${addDaysIsoDate(day, 1)}`),
  });
  const list = (data?.workouts ?? []).filter((w) => workoutStartDay(w) === day);
  return (
    <Card className="p-5 space-y-2">
      <h2 className="text-base font-semibold text-ink">Workouts</h2>
      {isPending && <Skeleton className="h-10 w-full" />}
      {!isPending && list.length === 0 && <p className="text-sm text-ink-muted">No workout on this day.</p>}
      {list.map((w) => (
        <button key={w.id} type="button" onClick={onOpen} className="block w-full rounded-xl bg-well px-3 py-2.5 text-left cursor-pointer">
          <span className="block truncate text-sm font-semibold text-ink">{w.title}</span>
          <span className="block text-xs text-ink-muted tabular-nums">
            {formatDuration(w.duration_seconds)} · {Math.round(formatWeight(w.total_volume_kg, unit)).toLocaleString()} {unit} · {w.exercises.length}{" "}
            {w.exercises.length === 1 ? "exercise" : "exercises"}
          </span>
        </button>
      ))}
    </Card>
  );
}
