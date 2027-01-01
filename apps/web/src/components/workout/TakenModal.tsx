import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Clock, Search } from "lucide-react";
import { apiGet } from "../../lib/api";
import { instead } from "../../lib/plans";
import { loadWish } from "../../lib/plan-wish";
import type { Exercise, WorkoutExercise } from "../../lib/types";
import { useActiveWorkoutStore } from "../../stores/active-workout-store";
import { Modal, Skeleton, useToast } from "../ui/primitives";
import { ExerciseThumbnail } from "./ExerciseMedia";

/** Somebody is on your machine: do the same movement elsewhere, or come back to it. */
export function TakenModal({ ex, exIndex, onSearch, onClose }: { ex: WorkoutExercise; exIndex: number; onSearch: () => void; onClose: () => void }) {
  const workout = useActiveWorkoutStore((s) => s.workout);
  const takeInstead = useActiveWorkoutStore((s) => s.takeInstead);
  const reorderExercises = useActiveWorkoutStore((s) => s.reorderExercises);
  const { toast } = useToast();
  const { data, error } = useQuery({
    queryKey: ["exercises", "", ""],
    queryFn: () => apiGet<{ exercises: Exercise[] }>("/api/v1/exercises?"),
  });
  const choices = useMemo(
    () => (data ? instead({ slug: ex.exercise_slug ?? "", primary_muscle: ex.primary_muscle, equipment: ex.equipment, tracking_type: ex.tracking_type }, data.exercises, new Set(loadWish().kit), new Set(workout?.exercises.map((e) => e.exercise_id))) : []),
    [data, ex, workout]
  );
  const started = ex.sets.some((s) => s.is_completed);
  // The next exercise with something left to do; a superset stays together
  const later = ex.superset_id === null ? (workout?.exercises.findIndex((e, i) => i > exIndex && e.sets.some((s) => !s.is_completed)) ?? -1) : -1;
  const row = "flex min-h-14 w-full items-center gap-3 py-2 text-left cursor-pointer";

  return (
    <Modal open onOpenChange={(o) => !o && onClose()} title="Machine taken?" description={ex.exercise_name} maxWidth="max-w-md">
      <div className="space-y-4">
        {later > 0 && (
          <button
            type="button"
            onClick={() => {
              const next = workout!.exercises[later].exercise_name;
              reorderExercises(exIndex, later);
              toast(`${next} first, then ${ex.exercise_name}`, "success");
              onClose();
            }}
            className="flex w-full items-center gap-3 rounded-xl bg-raised px-3 py-3 text-left hover:bg-raised-hover cursor-pointer"
          >
            <Clock className="h-5 w-5 shrink-0 text-ink-soft" />
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-ink">Come back to it</span>
              <span className="block text-sm text-ink-muted">{workout!.exercises[later].exercise_name} first</span>
            </span>
          </button>
        )}
        <div>
          <div className="text-sm text-ink-muted">{started ? "Do your remaining sets with" : "Or do this instead"}</div>
          {!data && !error && <Skeleton className="mt-2 h-40 rounded-xl" />}
          <ul className="divide-y divide-ink/[0.06]">
            {choices.map((e) => (
              <li key={e.id}>
                <button
                  type="button"
                  onClick={() => {
                    void takeInstead(exIndex, e).then(() => toast(`${e.name} it is`, "success"));
                    onClose();
                  }}
                  className={row}
                >
                  <ExerciseThumbnail name={e.name} slug={e.slug} imageUrls={e.image_urls} className="h-11 w-11 rounded-lg" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-ink">{e.name}</span>
                    <span className="block text-sm capitalize text-ink-muted">{e.equipment.replace(/_/g, " ")}</span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-ink-faint" />
                </button>
              </li>
            ))}
            <li>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSearch();
                }}
                className={row}
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-raised text-ink-soft">
                  <Search className="h-5 w-5" />
                </span>
                <span className="text-sm font-semibold text-ink">Something else</span>
              </button>
            </li>
          </ul>
        </div>
      </div>
    </Modal>
  );
}
