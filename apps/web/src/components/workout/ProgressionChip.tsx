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
import { useAuthStore } from "../../stores/auth-store";
import { usePlateaus } from "./PlateauCard";
import { cn } from "../ui/primitives";

const ACTION: Record<ProgressionSuggestion["action"], { title: string; why: string }> = {
  start: { title: "Start here", why: "A good first weight to try" },
  increase: { title: "Add weight", why: "You reached all your reps last time" },
  add_reps: { title: "Add reps", why: "Same weight, one more rep per set" },
  hold: { title: "Repeat the weight", why: "Get every set into your rep range first" },
  deload: { title: "Go lighter today", why: "A lighter session helps you recover" },
};

/** The next target from the person's own history, written out. A tap fills the open sets. */
export function ProgressionChip({
  ex,
  exIndex,
  unit,
  load,
  show,
  onOpenDetail,
}: {
  ex: WorkoutExercise;
  exIndex: number;
  unit: "kg" | "lb";
  load: LoadView;
  /** The target; the plateau line has a switch of its own */
  show: boolean;
  onOpenDetail: () => void;
}) {
  const updateSet = useActiveWorkoutStore((s) => s.updateSet);
  const [open, setOpen] = useState(false);
  const effort = useAuthStore((s) => s.user?.rpe_mode) ?? "rpe";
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
      effort,
    });
  }, [data, unit, ex.primary_muscle, ex.equipment, routineRange, load.adds, load.start, effort]);

  const plateauLine = plateau && (
    <button type="button" onClick={onOpenDetail} className="flex min-h-9 w-full items-center text-left text-xs text-ink-soft cursor-pointer">
      <span>
        No progress for {plateau.weeks} weeks. <span className="font-semibold text-ink underline">See what could help</span>
      </span>
    </button>
  );

  if (!eligible || !suggestion) return plateauLine ? <div className="mt-2">{plateauLine}</div> : null;

  const apply = () => {
    ex.sets.forEach((set, i) => {
      if (set.is_completed || set.set_type === "warmup") return;
      updateSet(exIndex, i, { weight_kg: suggestion.weight_kg, reps: suggestion.reps });
    });
  };

  const down = suggestion.action === "deload" || suggestion.status === "regressing";
  const Icon = down ? TrendingDown : suggestion.action === "increase" ? TrendingUp : Sparkles;

  const { title, why } = ACTION[suggestion.action];

  return (
    <div className="mt-3">
      <div className="rounded-lg bg-raised">
        <div className="flex items-stretch">
          <button type="button" onClick={apply} title="Tap to fill your open sets" className="flex min-w-0 flex-1 items-center gap-3 py-2.5 pl-3 text-left cursor-pointer">
            <Icon className={cn("h-5 w-5 shrink-0", down ? "text-warning" : "text-ink")} />
            <span className="min-w-0">
              <span className="block text-base font-bold leading-snug text-ink">
                {title}: {load.adds ? `+${load.show(suggestion.weight_kg)}` : suggestion.weight} {unit} × {suggestion.reps} reps
              </span>
              <span className="block text-sm leading-snug text-ink-muted">{why}</span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-label="Why this suggestion"
            className="flex w-11 shrink-0 items-center justify-center text-ink-muted hover:text-ink cursor-pointer"
          >
            {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
        </div>
        {open && (
          <div className="space-y-1.5 px-3 pb-3 text-sm text-ink-soft">
            <p>Tap the line above to fill your open sets.</p>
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
      {plateauLine}
    </div>
  );
}
