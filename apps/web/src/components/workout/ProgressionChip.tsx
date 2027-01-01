import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronUp, Sparkles, TrendingDown, TrendingUp } from "lucide-react";
import { apiGet } from "../../lib/api";
import {
  defaultRepRange,
  defaultStep,
  suggestProgression,
  type ProgressionSession,
  type ProgressionSuggestion,
} from "../../lib/progression";
import type { LoadView } from "../../lib/exercise-load";
import type { Routine, WorkoutExercise } from "../../lib/types";
import { useActiveWorkoutStore } from "../../stores/active-workout-store";
import { usePlateaus } from "./PlateauCard";
import { cn } from "../ui/primitives";

const ACTION_LABEL: Record<ProgressionSuggestion["action"], string> = {
  start: "Start here",
  increase: "Add weight",
  add_reps: "Add reps",
  hold: "Repeat load",
  deload: "Deload",
};

/** One line with rest time, the next target from the person's own history (a tap fills the open sets) and notes. */
export function ProgressionChip({
  ex,
  exIndex,
  unit,
  load,
  show,
  onOpenDetail,
  before,
  after,
}: {
  ex: WorkoutExercise;
  exIndex: number;
  unit: "kg" | "lb";
  load: LoadView;
  /** The target; the plateau line has a switch of its own */
  show: boolean;
  onOpenDetail: () => void;
  /** Share the line with the target: rest time and notes */
  before: React.ReactNode;
  after: React.ReactNode;
}) {
  const updateSet = useActiveWorkoutStore((s) => s.updateSet);
  const [open, setOpen] = useState(false);
  const plateau = usePlateaus()?.find((p) => p.exercise_id === ex.exercise_id);
  const eligible = show && (ex.tracking_type === "weight_reps" || ex.tracking_type === "bodyweight_reps");

  const { data } = useQuery({
    queryKey: ["exercise-history", ex.exercise_id, "progression"],
    queryFn: () => apiGet<{ sessions: ProgressionSession[] }>(`/api/v1/exercises/${ex.exercise_id}/history?limit=8`),
    staleTime: 5 * 60_000,
    enabled: eligible,
  });

  // A rep range set in the routine (e.g. 6-8) wins over the built-in guess.
  const routineId = useActiveWorkoutStore((s) => s.workout?.routine_id ?? null);
  const { data: routinesData } = useQuery({
    queryKey: ["routines", false],
    queryFn: () => apiGet<{ routines: Routine[] }>("/api/v1/routines"),
    staleTime: 60_000,
    enabled: eligible && routineId !== null,
  });
  const routineRange = useMemo(() => {
    const routine = routinesData?.routines.find((r) => r.id === routineId);
    const rex = routine?.exercises.find((e) => e.exercise_id === ex.exercise_id);
    const sets = (rex?.sets ?? []).filter(
      (x) => x.set_type !== "warmup" && x.target_reps_min != null && x.target_reps_max != null && x.target_reps_max > x.target_reps_min
    );
    if (sets.length === 0) return null;
    return {
      min: Math.min(...sets.map((x) => x.target_reps_min as number)),
      max: Math.max(...sets.map((x) => x.target_reps_max as number)),
    };
  }, [routinesData, routineId, ex.exercise_id]);

  const suggestion = useMemo(() => {
    if (!data?.sessions?.length) return null;
    return suggestProgression({
      sessions: data.sessions,
      unit,
      repRange: routineRange ?? defaultRepRange(ex.primary_muscle, ex.equipment),
      step: defaultStep(ex.equipment, unit),
      base: load.adds ? load.start : 0,
    });
  }, [data, unit, ex.primary_muscle, ex.equipment, routineRange, load.adds, load.start]);

  const plateauLine = plateau && (
    <button type="button" onClick={onOpenDetail} className="flex min-h-9 w-full items-center text-left text-xs text-ink-soft cursor-pointer">
      <span>
        No progress for {plateau.weeks} weeks. <span className="font-semibold text-ink underline">See what could help</span>
      </span>
    </button>
  );

  if (!eligible || !suggestion) {
    return (
      <div className="px-3">
        <div className="flex items-center justify-between">
          {before}
          {after}
        </div>
        {plateauLine}
      </div>
    );
  }

  const apply = () => {
    ex.sets.forEach((set, i) => {
      if (set.is_completed || set.set_type === "warmup") return;
      updateSet(exIndex, i, { weight_kg: suggestion.weight_kg, reps: suggestion.reps });
    });
  };

  const down = suggestion.action === "deload" || suggestion.status === "regressing";
  const Icon = down ? TrendingDown : suggestion.action === "increase" ? TrendingUp : Sparkles;

  return (
    <div className="px-3">
      <div className="flex items-center gap-1 pb-2 pt-1">
        {before}
        <span className="mx-2 h-8 w-px shrink-0 bg-ink/15" />
        <button type="button" onClick={apply} className="inline-flex min-h-12 min-w-0 items-center gap-2.5 text-left cursor-pointer" title="Tap to fill your open sets">
          <Icon className={cn("w-5 h-5 shrink-0", down ? "text-warning" : "text-ink")} />
          <span className="min-w-0">
          <span className="block text-xs text-ink-muted">{ACTION_LABEL[suggestion.action]}</span>
          <span className="block truncate font-stat text-2xl font-bold leading-tight text-ink">
            {load.adds ? `+${load.show(suggestion.weight_kg)}` : suggestion.weight} {unit} × {suggestion.reps}
          </span>
          </span>
        </button>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-label="Why this suggestion"
          className="flex h-9 w-9 shrink-0 items-center justify-center text-ink-muted hover:text-ink cursor-pointer"
        >
          {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
        <span className="flex-1" />
        {after}
      </div>
      {plateauLine}
        {open && (
          <div className="mb-2 space-y-1.5 rounded-lg bg-well p-3 text-xs text-ink-soft">
            <p className="text-sm font-semibold text-ink">{ACTION_LABEL[suggestion.action]}. Tap the target to fill your open sets.</p>
            {suggestion.reasons.map((r, i) => (
              <p key={i}>{r}</p>
            ))}
            <p className="text-ink-faint">
              Est. 1RM {suggestion.e1rm} {unit}
              {suggestion.trend_pct !== null && ` · ${suggestion.trend_pct >= 0 ? "+" : ""}${suggestion.trend_pct}% vs recent`} · range{" "}
              {suggestion.rep_range.min}-{suggestion.rep_range.max}{routineRange ? " (your routine)" : ""} · confidence {suggestion.confidence}
            </p>
          </div>
        )}
    </div>
  );
}
