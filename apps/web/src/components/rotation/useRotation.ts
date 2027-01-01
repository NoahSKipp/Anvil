import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { todayIsoDate } from "@anvil/shared";
import { apiGet } from "../../lib/api";
import { blockState, type BlockState } from "../../lib/block";
import { countedFrom, trainedDays } from "../../lib/trained-days";
import { resolveRotation, type RotationState } from "../../lib/rotation";
import type { Routine, RoutineRotation } from "../../lib/types";
import { useAuthStore } from "../../stores/auth-store";

export function useRotation() {
  const rotation = useAuthStore((s) => s.user?.routine_rotation ?? null) as RoutineRotation | null;
  const today = todayIsoDate();

  const { data: routinesData } = useQuery({
    queryKey: ["routines", false],
    queryFn: () => apiGet<{ routines: Routine[] }>("/api/v1/routines"),
    staleTime: 60_000,
  });
  const from = rotation ? countedFrom(rotation) : today;
  const { data: days } = useQuery({
    queryKey: ["workouts", "days", from],
    queryFn: () => trainedDays(from),
    enabled: rotation !== null,
    staleTime: 30_000,
  });

  const routines = routinesData?.routines ?? [];
  const trained = useMemo(() => new Set(days ?? []), [days]);
  const state: RotationState | null = useMemo(() => (rotation ? resolveRotation(rotation, trained, today) : null), [rotation, trained, today]);
  const week: BlockState | null = useMemo(() => (rotation?.block && days ? blockState(rotation.block, trained) : null), [rotation, days, trained]);

  return { rotation, state, week, routines, today, routineById: new Map(routines.map((r) => [r.id, r])) };
}
