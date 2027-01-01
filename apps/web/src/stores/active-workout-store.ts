import { savedStartWeightKg } from "../lib/exercise-load";
import { findCurrentSet } from "../lib/current-set";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { SetType } from "@anvil/shared";
import { apiDelete, apiGet, apiPost, apiPut, sendFinishedWorkout } from "../lib/api";
import { OfflineError, isOffline } from "../lib/offline/connection";
import { isWaitingFor, newId } from "../lib/offline/waiting";
import { finishedLocally, workoutFromRoutine } from "../lib/offline/local-workout";
import { alignPrevious, forWeek } from "../lib/block";
import { weekOfRoutine } from "../lib/trained-days";
import type { WorkoutStreak } from "../lib/streak";
import type {
  Exercise,
  HeartRateSample,
  PersonalRecord,
  PreviousSet,
  Routine,
  Workout,
  WorkoutExercise,
  WorkoutSet,
} from "../lib/types";
import {
  clearWearHeartRateSession,
  getConnectedWearNodes,
  getLatestWearHeartRate,
  isWearSyncSupported,
  notifyWearWorkoutFinished,
  pushActiveWorkoutToWear,
  subscribeWearEvents,
  syncRoutinesCatalogToWear,
  type WearActiveWorkoutPayload,
} from "../lib/wear-sync";
import { useAuthStore } from "./auth-store";

export interface HevyCrosspostResult {
  status: "synced" | "failed" | "skipped";
  reason?: "disabled" | "no_key" | "not_found" | "no_sets";
  error?: string | null;
  hevy_workout_id?: string | null;
}

export interface FinishResult {
  workout: Workout;
  new_prs: PersonalRecord[];
  routine_diff_detected: boolean;
  routine_diff_summary: string[];
  routine_updated: boolean;
  post_id?: string | null;
  post_visibility?: "public" | "friends" | "private" | null;
  hevy?: HevyCrosspostResult;
  strava?: { status: "synced" | "failed" | "skipped"; error?: string };
  /** Missing without a connection and from a server before 0.58 */
  streak?: WorkoutStreak | null;
  /** Finished without a connection: the server gets it later. */
  waiting?: boolean;
}

interface ActiveWorkoutState {
  workout: Workout | null;
  /** The open workout was started without a connection and the server doesn't have it yet. */
  onlyHere: boolean;
  /** Changes since the server last took the open workout */
  unsent: boolean;
  sheetOpen: boolean;
  syncing: boolean;
  lastSyncedAt: string | null;
  restTimer: {
    exerciseName: string;
    totalSeconds: number;
    endsAt: number;
  } | null;
  /** Counts down a timed set, such as a plank */
  setTimer: {
    /** clientId of the set */
    setId: string;
    exerciseName: string;
    totalSeconds: number;
    /** After a few seconds to get into position */
    startsAt: number;
    endsAt: number;
  } | null;

  // Wear OS companion state
  wearConnected: boolean;
  wearDeviceName: string | null;
  liveBpm: number | null;
  activeCaloriesKcal: number;
  heartRateSamples: HeartRateSample[];

  openSheet: () => void;
  closeSheet: () => void;
  hydrateFromServer: () => Promise<void>;
  initWearSync: () => () => void;
  refreshWearNodes: () => Promise<void>;
  pushWearState: () => void;
  startWorkout: (opts?: { routineId?: string; title?: string }) => Promise<Workout>;
  updateMeta: (patch: { title?: string; description?: string }) => void;
  /** Moves the start so that the clock shows this. */
  setElapsed: (seconds: number) => void;
  addExercise: (ex: Exercise, defaultRestSeconds?: number) => Promise<void>;
  swapExercise: (exerciseIndex: number, newEx: Exercise) => Promise<void>;
  removeExercise: (exerciseIndex: number) => void;
  reorderExercises: (fromIndex: number, toIndex: number) => void;
  updateExerciseField: (
    exerciseIndex: number,
    patch: Partial<Pick<WorkoutExercise, "notes" | "rest_seconds" | "superset_id">>
  ) => void;
  addSet: (exerciseIndex: number) => void;
  removeSet: (exerciseIndex: number, setIndex: number) => void;
  restoreSet: (exerciseIndex: number, setIndex: number, restored: WorkoutSet) => void;
  updateSet: (exerciseIndex: number, setIndex: number, patch: Partial<WorkoutSet>) => void;
  toggleSetComplete: (exerciseIndex: number, setIndex: number, autoRest?: boolean) => void;
  /** Moves every weight of an exercise after its starting weight changed. */
  shiftExerciseWeights: (exerciseId: string, deltaKg: number) => void;
  startRestTimer: (seconds: number, exerciseName: string) => void;
  adjustRestTimer: (deltaSeconds: number) => void;
  clearRestTimer: () => void;
  startSetTimer: (exerciseIndex: number, setIndex: number, seconds: number) => void;
  /** Ends the set timer. With seconds the set is logged with that time. */
  endSetTimer: (seconds?: number) => void;
  /** Puts warm-up sets in front; warm-ups that are still open are replaced. */
  setWarmups: (exerciseIndex: number, warmups: Array<{ weight_kg: number; reps: number }>) => void;
  /** Goes on with another exercise. Sets already done stay with the first one. */
  takeInstead: (exerciseIndex: number, newEx: Exercise) => Promise<void>;
  startFromHistory: (source: Workout) => Promise<Workout>;
  finishWorkout: (
    opts?: boolean | { updateRoutine?: boolean; isPrivate?: boolean; gym?: string | null; photoUrl?: string | null; durationSeconds?: number }
  ) => Promise<FinishResult>;
  discardWorkout: () => Promise<void>;
  clearLocal: () => void;
}

/** Time to get into position before a timed set counts */
export const GET_READY_SECONDS = 5;

let syncTimeout: ReturnType<typeof setTimeout> | null = null;

function serializePayload(w: Workout) {
  return {
    title: w.title,
    description: w.description,
    start_time: w.start_time,
    exercises: w.exercises.map((ex, i) => ({
      exercise_id: ex.exercise_id,
      order_index: i,
      superset_id: ex.superset_id,
      rest_seconds: ex.rest_seconds,
      notes: ex.notes,
      sets: ex.sets.map((s, j) => ({
        set_index: j,
        set_type: s.set_type,
        weight_kg: s.weight_kg,
        reps: s.reps,
        distance_km: s.distance_km,
        duration_seconds: s.duration_seconds,
        rpe: s.rpe,
        is_completed: s.is_completed,
        completed_at: s.completed_at ?? null,
      })),
    })),
  };
}

function buildWearPayload(state: ActiveWorkoutState): WearActiveWorkoutPayload | null {
  const w = state.workout;
  if (!w) return null;
  const current = findCurrentSet(w.exercises);
  const currentExerciseIndex = current?.exerciseIndex ?? 0;
  const currentSetIndex = current?.setIndex ?? 0;
  const weightUnit = useAuthStore.getState().user?.weight_unit ?? "kg";
  return {
    workoutId: w.id,
    title: w.title,
    startTime: w.start_time,
    weightUnit,
    currentExerciseIndex,
    currentSetIndex,
    restTimerEndsAt: state.restTimer?.endsAt ?? null,
    restTimerTotalSeconds: state.restTimer?.totalSeconds ?? null,
    exercises: w.exercises.map((ex) => ({
      name: ex.exercise_name,
      primaryMuscle: ex.primary_muscle,
      trackingType: ex.tracking_type,
      restSeconds: ex.rest_seconds ?? 90,
      startWeightKg: ex.tracking_type === "weight_reps" ? savedStartWeightKg(ex.exercise_id) : 0,
      sets: ex.sets.map((s, j) => {
        const prev = ex.previous_sets?.[j];
        return {
          setIndex: j,
          setType: s.set_type,
          weightKg: s.weight_kg,
          reps: s.reps,
          previousWeightKg: prev?.weight_kg ?? null,
          previousReps: prev?.reps ?? null,
          isCompleted: s.is_completed,
        };
      }),
    })),
  };
}

function scheduleServerSync(get: () => ActiveWorkoutState, set: (s: Partial<ActiveWorkoutState>) => void) {
  if (isWearSyncSupported()) {
    const payload = buildWearPayload(get());
    if (payload) {
      void pushActiveWorkoutToWear(payload);
    }
  }
  if (!get().unsent) set({ unsent: true });
  if (syncTimeout) clearTimeout(syncTimeout);
  syncTimeout = setTimeout(async () => {
    const current = get().workout;
    if (!current || isOffline()) return;
    set({ syncing: true });
    try {
      if (get().onlyHere) {
        const { workout, resumed } = await apiPost<{ workout: Workout; resumed?: boolean }>("/api/v1/workouts/active", {
          id: current.id,
          title: current.title,
          routine_id: current.routine_id,
          start_time: current.start_time,
        });
        // Another device has a workout open: this one is sent when it is finished
        if (resumed || workout.id !== current.id) return set({ syncing: false });
        set({ onlyHere: false });
      }
      await apiPut(`/api/v1/workouts/active/${current.id}`, serializePayload(current));
      set({
        syncing: false,
        lastSyncedAt: new Date().toISOString(),
        ...(get().workout === current ? { unsent: false } : {}),
      });
    } catch {
      set({ syncing: false });
    }
  }, 600);
}

function ensureClientIds(w: Workout): Workout {
  return {
    ...w,
    exercises: w.exercises.map((ex, i) => ({
      ...ex,
      clientId: ex.clientId ?? ex.id ?? `ex-${i}-${Date.now()}`,
      sets: ex.sets.map((s, j) => ({
        ...s,
        clientId: s.clientId ?? s.id ?? `set-${i}-${j}-${Date.now()}`,
      })),
    })),
  };
}

async function previousSetsOf(exerciseId: string): Promise<PreviousSet[]> {
  try {
    return (await apiGet<{ sets: PreviousSet[] }>(`/api/v1/exercises/${exerciseId}/previous-sets`)).sets;
  } catch {
    return [];
  }
}

/** Opens a workout on the server, or only on this device when the server can't be reached. */
async function openWorkout(opts: { routineId?: string; title?: string }) {
  const id = newId();
  if (!isOffline()) {
    try {
      const data = await apiPost<{ workout: Workout; resumed?: boolean }>("/api/v1/workouts/active", {
        id,
        routine_id: opts.routineId ?? null,
        title: opts.title,
      });
      // The workout still open there may be one that was finished here and is waiting to be sent
      if (!data.resumed || !isWaitingFor(data.workout.id)) return { ...data, onlyHere: false };
    } catch (err) {
      if (!(err instanceof OfflineError)) throw err;
    }
  }
  let routine: Routine | undefined;
  if (opts.routineId) {
    routine = (await apiGet<{ routines: Routine[] }>("/api/v1/routines")).routines.find((r) => r.id === opts.routineId);
    if (!routine) throw new OfflineError("You're offline, and this routine is not saved on this device yet.");
  }
  const previous = await Promise.all((routine?.exercises ?? []).map((e) => previousSetsOf(e.exercise_id)));
  return { workout: workoutFromRoutine(id, opts.title, routine, previous), resumed: false, onlyHere: true };
}

/** Starting over an open workout would silently reopen or overwrite it. */
function assertNoActiveWorkout(w: Workout | null): void {
  if (w) throw new Error(`"${w.title}" is still in progress. Finish or discard it first.`);
}

export const useActiveWorkoutStore = create<ActiveWorkoutState>()(
  persist(
    (set, get) => ({
      workout: null,
      onlyHere: false,
      unsent: false,
      sheetOpen: false,
      syncing: false,
      lastSyncedAt: null,
      restTimer: null,
          setTimer: null,
      wearConnected: false,
      wearDeviceName: null,
      liveBpm: null,
      activeCaloriesKcal: 0,
      heartRateSamples: [],

      openSheet: () => set({ sheetOpen: true }),
      closeSheet: () => set({ sheetOpen: false }),

      refreshWearNodes: async () => {
        if (!isWearSyncSupported()) return;
        const nodes = await getConnectedWearNodes();
        if (nodes.length > 0) {
          set({ wearConnected: true, wearDeviceName: nodes[0].displayName });
        } else {
          set({ wearConnected: false });
        }
      },

      pushWearState: () => {
        if (!isWearSyncSupported()) return;
        const payload = buildWearPayload(get());
        if (payload) {
          void pushActiveWorkoutToWear(payload);
        }
      },

      initWearSync: () => {
        if (!isWearSyncSupported()) return () => {};
        let disposed = false;
        let unsubscribe: (() => void) | null = null;

        void get().refreshWearNodes();
        // The catalog sync also refreshes starting weights, so send the workout again after it
        void syncRoutinesCatalogToWear(useAuthStore.getState().user?.weight_unit ?? "kg").then(() => get().pushWearState());

        void subscribeWearEvents({
          onSetCompleted: (ev) => {
            const w = get().workout;
            if (!w || (ev.workoutId && !ev.workoutId.startsWith("pending-") && ev.workoutId !== w.id)) return;
            const ex = w.exercises[ev.exerciseIndex];
            if (!ex || !ex.sets[ev.setIndex]) return;
            if (ev.weightKg !== undefined || ev.reps !== undefined) {
              get().updateSet(ev.exerciseIndex, ev.setIndex, {
                ...(ev.weightKg !== undefined ? { weight_kg: ev.weightKg } : {}),
                ...(ev.reps !== undefined ? { reps: ev.reps } : {}),
              });
            }
            const curSet = get().workout?.exercises[ev.exerciseIndex]?.sets[ev.setIndex];
            const desiredCompleted = ev.completed ?? true;
            if (curSet && curSet.is_completed !== desiredCompleted) {
              get().toggleSetComplete(ev.exerciseIndex, ev.setIndex, true);
            }
          },
          onRestAction: (ev) => {
            if (ev.action === "add15") get().adjustRestTimer(15);
            else if (ev.action === "sub15") get().adjustRestTimer(-15);
            else if (ev.action === "skip") get().clearRestTimer();
            get().pushWearState();
          },
          onHeartRate: (ev) => {
            if (!ev || typeof ev.bpm !== "number" || ev.bpm < 30 || ev.bpm > 240) return;
            const state = get();
            const sample: HeartRateSample = {
              timestamp: ev.timestamp || new Date().toISOString(),
              bpm: Math.round(ev.bpm),
            };
            const nextSamples = [...state.heartRateSamples.slice(-1199), sample];
            set({
              wearConnected: true,
              wearDeviceName: ev.deviceName || state.wearDeviceName || "Wear OS Watch",
              liveBpm: Math.round(ev.bpm),
              activeCaloriesKcal:
                typeof ev.activeCaloriesKcal === "number" && ev.activeCaloriesKcal > 0
                  ? Math.max(ev.activeCaloriesKcal, state.activeCaloriesKcal)
                  : state.activeCaloriesKcal,
              heartRateSamples: nextSamples,
            });
          },
          onRequestSync: () => {
            void syncRoutinesCatalogToWear(useAuthStore.getState().user?.weight_unit ?? "kg");
            if (get().workout) {
              get().pushWearState();
            }
          },
          onStartWorkout: (ev) => {
            if (get().workout) {
              get().pushWearState();
              return;
            }
            void get()
              .startWorkout({
                routineId: ev.routineId ?? undefined,
                title: ev.title ?? undefined,
              })
              .catch(() => {});
          },
          onFinishWorkout: () => {
            if (!get().workout) return;
            void get()
              .finishWorkout()
              .then(() => syncRoutinesCatalogToWear(useAuthStore.getState().user?.weight_unit ?? "kg"))
              .catch(() => {});
          },
          onDiscardWorkout: () => {
            if (!get().workout) return;
            void get().discardWorkout().catch(() => {});
          },
        }).then((unsub) => {
          if (disposed) unsub();
          else unsubscribe = unsub;
        });

        return () => {
          disposed = true;
          if (unsubscribe) unsubscribe();
        };
      },

      hydrateFromServer: async () => {
        try {
          if (get().onlyHere && get().workout) return scheduleServerSync(get, set);
          const data = await apiGet<{ workout: Workout | null }>("/api/v1/workouts/active");
          if (get().onlyHere && get().workout) return;
          if (data.workout && isWaitingFor(data.workout.id)) return;
          if (data.workout) {
            const local = get().workout;
            if (!local || local.id !== data.workout.id) {
              set({ workout: ensureClientIds(data.workout), onlyHere: false, unsent: false });
            } else if (get().unsent) {
              // Sets done without a connection
              scheduleServerSync(get, set);
            }
          } else if (get().workout) {
            set({ workout: null, onlyHere: false, sheetOpen: false, restTimer: null, setTimer: null });
          }
        } catch {
          // stay resilient offline with local storage draft
        }
      },

      startWorkout: async (opts) => {
        assertNoActiveWorkout(get().workout);
        const data = await openWorkout({ routineId: opts?.routineId, title: opts?.title });
        const week = opts?.routineId && !data.resumed ? await weekOfRoutine(useAuthStore.getState().user?.routine_rotation, opts.routineId) : null;
        const w = ensureClientIds(week ? forWeek(data.workout, week) : data.workout);
        set({
          workout: w,
          onlyHere: data.onlyHere,
          unsent: data.onlyHere,
          sheetOpen: true,
          restTimer: null,
          setTimer: null,
          liveBpm: null,
          activeCaloriesKcal: 0,
          heartRateSamples: [],
        });
        if (isWearSyncSupported()) {
          void clearWearHeartRateSession();
          get().pushWearState();
        }
        if (data.resumed) throw new Error(`"${w.title}" was still in progress, so it was reopened.`);
        if (week) scheduleServerSync(get, set);
        return w;
      },

      updateMeta: (patch) => {
        const w = get().workout;
        if (!w) return;
        set({ workout: { ...w, ...patch } });
        scheduleServerSync(get, set);
      },

      setElapsed: (seconds) => {
        const w = get().workout;
        if (!w) return;
        set({ workout: { ...w, start_time: new Date(Date.now() - seconds * 1000).toISOString() } });
        scheduleServerSync(get, set);
      },

      addExercise: async (ex, defaultRestSeconds) => {
        const w = get().workout;
        if (!w) return;
        let previousSets: PreviousSet[] = [];
        try {
          const prev = await apiGet<{ sets: PreviousSet[] }>(`/api/v1/exercises/${ex.id}/previous-sets`);
          previousSets = prev.sets;
        } catch {
          previousSets = [];
        }

        const defaultSets: WorkoutSet[] =
          previousSets.length > 0
            ? previousSets.map((p, i) => ({
                clientId: `set-new-${Date.now()}-${i}`,
                set_index: i,
                set_type: p.set_type as SetType,
                weight_kg: p.weight_kg,
                reps: p.reps,
                distance_km: p.distance_km,
                duration_seconds: p.duration_seconds,
                rpe: null,
                is_completed: false,
              }))
            : [
                {
                  clientId: `set-new-${Date.now()}-0`,
                  set_index: 0,
                  set_type: "normal",
                  weight_kg: null,
                  reps: null,
                  distance_km: null,
                  duration_seconds: null,
                  rpe: null,
                  is_completed: false,
                },
              ];

        const nextEx: WorkoutExercise = {
          clientId: `ex-new-${Date.now()}`,
          exercise_id: ex.id,
          exercise_slug: ex.slug,
          exercise_name: ex.name,
          primary_muscle: ex.primary_muscle,
          secondary_muscles: ex.secondary_muscles,
          equipment: ex.equipment,
          tracking_type: ex.tracking_type,
          image_urls: ex.image_urls ?? [],
          order_index: w.exercises.length,
          superset_id: null,
          rest_seconds: defaultRestSeconds ?? 90,
          notes: null,
          previous_sets: previousSets,
          sets: defaultSets,
        };

        set({ workout: { ...w, exercises: [...w.exercises, nextEx] } });
        scheduleServerSync(get, set);
      },

      swapExercise: async (exerciseIndex, newEx) => {
        const w = get().workout;
        if (!w || !w.exercises[exerciseIndex]) return;
        let previousSets: PreviousSet[] = [];
        try {
          const prev = await apiGet<{ sets: PreviousSet[] }>(`/api/v1/exercises/${newEx.id}/previous-sets`);
          previousSets = prev.sets;
        } catch {
          previousSets = [];
        }
        const next = w.exercises.slice();
        next[exerciseIndex] = {
          ...next[exerciseIndex],
          exercise_id: newEx.id,
          exercise_slug: newEx.slug,
          exercise_name: newEx.name,
          primary_muscle: newEx.primary_muscle,
          secondary_muscles: newEx.secondary_muscles,
          equipment: newEx.equipment,
          tracking_type: newEx.tracking_type,
          image_urls: newEx.image_urls ?? [],
          previous_sets: previousSets,
          // The routine note described the old exercise; it makes no sense on the new one.
          notes: null,
          // Replace the old exercise's numbers with this exercise's own previous performance
          sets: next[exerciseIndex].sets.map((s, j) => {
            const p = previousSets[j] ?? previousSets[previousSets.length - 1];
            return {
              ...s,
              weight_kg: p?.weight_kg ?? null,
              reps: p?.reps ?? null,
              distance_km: p?.distance_km ?? null,
              duration_seconds: p?.duration_seconds ?? null,
              rpe: null,
              is_completed: false,
              completed_at: null,
            };
          }),
        };
        set({ workout: { ...w, exercises: next } });
        scheduleServerSync(get, set);
      },

      removeExercise: (exerciseIndex) => {
        const w = get().workout;
        if (!w) return;
        const next = w.exercises
          .filter((_, i) => i !== exerciseIndex)
          .map((ex, i) => ({ ...ex, order_index: i }));
        set({ workout: { ...w, exercises: next } });
        scheduleServerSync(get, set);
      },

      reorderExercises: (fromIndex, toIndex) => {
        const w = get().workout;
        if (!w || fromIndex === toIndex) return;
        const next = w.exercises.slice();
        const [moved] = next.splice(fromIndex, 1);
        next.splice(toIndex, 0, moved);
        set({ workout: { ...w, exercises: next.map((ex, i) => ({ ...ex, order_index: i })) } });
        scheduleServerSync(get, set);
      },

      updateExerciseField: (exerciseIndex, patch) => {
        const w = get().workout;
        if (!w) return;
        const next = w.exercises.slice();
        next[exerciseIndex] = { ...next[exerciseIndex], ...patch };
        set({ workout: { ...w, exercises: next } });
        scheduleServerSync(get, set);
      },

      addSet: (exerciseIndex) => {
        const w = get().workout;
        if (!w) return;
        const next = w.exercises.slice();
        const ex = next[exerciseIndex];
        const prev = ex.sets[ex.sets.length - 1];
        const newSet: WorkoutSet = {
          clientId: `set-add-${Date.now()}-${ex.sets.length}`,
          set_index: ex.sets.length,
          set_type: "normal",
          weight_kg: prev?.weight_kg ?? null,
          reps: prev?.reps ?? null,
          distance_km: prev?.distance_km ?? null,
          duration_seconds: prev?.duration_seconds ?? null,
          rpe: null,
          is_completed: false,
        };
        next[exerciseIndex] = { ...ex, sets: [...ex.sets, newSet] };
        set({ workout: { ...w, exercises: next } });
        scheduleServerSync(get, set);
      },

      removeSet: (exerciseIndex, setIndex) => {
        const w = get().workout;
        if (!w) return;
        const next = w.exercises.slice();
        const ex = next[exerciseIndex];
        const sets = ex.sets
          .filter((_, i) => i !== setIndex)
          .map((s, idx) => ({ ...s, set_index: idx }));
        next[exerciseIndex] = { ...ex, sets };
        set({ workout: { ...w, exercises: next } });
        scheduleServerSync(get, set);
      },

      restoreSet: (exerciseIndex, setIndex, restored) => {
        const w = get().workout;
        if (!w || !w.exercises[exerciseIndex]) return;
        const next = w.exercises.slice();
        const ex = next[exerciseIndex];
        const sets = ex.sets.slice();
        sets.splice(Math.min(setIndex, sets.length), 0, restored);
        next[exerciseIndex] = { ...ex, sets: sets.map((x, idx) => ({ ...x, set_index: idx })) };
        set({ workout: { ...w, exercises: next } });
        scheduleServerSync(get, set);
      },

      updateSet: (exerciseIndex, setIndex, patch) => {
        const w = get().workout;
        if (!w) return;
        const next = w.exercises.slice();
        const ex = next[exerciseIndex];
        const sets = ex.sets.slice();
        sets[setIndex] = { ...sets[setIndex], ...patch };
        next[exerciseIndex] = { ...ex, sets };
        set({ workout: { ...w, exercises: next } });
        scheduleServerSync(get, set);
      },

      toggleSetComplete: (exerciseIndex, setIndex, autoRest = true) => {
        const w = get().workout;
        if (!w) return;
        const next = w.exercises.slice();
        const ex = next[exerciseIndex];
        const sets = ex.sets.slice();
        const current = sets[setIndex];
        const ghost = ex.previous_sets[setIndex];
        const nextCompleted = !current.is_completed;

        sets[setIndex] = {
          ...current,
          weight_kg:
            nextCompleted && current.weight_kg === null ? (ghost?.weight_kg ?? null) : current.weight_kg,
          reps: nextCompleted && current.reps === null ? (ghost?.reps ?? null) : current.reps,
          distance_km:
            nextCompleted && current.distance_km === null
              ? (ghost?.distance_km ?? null)
              : current.distance_km,
          duration_seconds:
            nextCompleted && current.duration_seconds === null
              ? (ghost?.duration_seconds ?? null)
              : current.duration_seconds,
          is_completed: nextCompleted,
          completed_at: nextCompleted ? new Date().toISOString() : null,
        };
        next[exerciseIndex] = { ...ex, sets };

        const update: Partial<ActiveWorkoutState> = { workout: { ...w, exercises: next } };
        const restSecs = ex.rest_seconds ?? 0;
        if (nextCompleted && autoRest && restSecs > 0) {
          update.restTimer = {
            exerciseName: ex.exercise_name,
            totalSeconds: restSecs,
            endsAt: Date.now() + restSecs * 1000,
          };
        }
        if (get().setTimer?.setId === current.clientId) update.setTimer = null;
        set(update);
        scheduleServerSync(get, set);
      },

      shiftExerciseWeights: (exerciseId, deltaKg) => {
        const w = get().workout;
        if (!w) return;
        const move = <T extends { weight_kg: number | null }>(s: T): T =>
          s.weight_kg === null ? s : { ...s, weight_kg: Math.max(0, Math.round((s.weight_kg + deltaKg) * 1000) / 1000) };
        const exercises = w.exercises.map((ex) =>
          ex.exercise_id === exerciseId
            ? { ...ex, sets: ex.sets.map(move), previous_sets: ex.previous_sets.map(move) }
            : ex
        );
        set({ workout: { ...w, exercises } });
        scheduleServerSync(get, set);
      },

      startRestTimer: (seconds, exerciseName) => {
        if (seconds <= 0) {
          set({ restTimer: null });
          return;
        }
        set({
          restTimer: {
            exerciseName,
            totalSeconds: seconds,
            endsAt: Date.now() + seconds * 1000,
          },
        });
      },

      adjustRestTimer: (deltaSeconds) => {
        const rt = get().restTimer;
        if (!rt) return;
        const newEnds = Math.max(Date.now(), rt.endsAt + deltaSeconds * 1000);
        const remaining = Math.ceil((newEnds - Date.now()) / 1000);
        set({
          restTimer: {
            ...rt,
            endsAt: newEnds,
            totalSeconds: Math.max(rt.totalSeconds, remaining),
          },
        });
      },

      clearRestTimer: () => set({ restTimer: null }),

      startSetTimer: (exerciseIndex, setIndex, seconds) => {
        const ex = get().workout?.exercises[exerciseIndex];
        const setId = ex?.sets[setIndex]?.clientId;
        if (!ex || !setId || seconds <= 0) return;
        const startsAt = Date.now() + GET_READY_SECONDS * 1000;
        set({
          restTimer: null,
          setTimer: { setId, exerciseName: ex.exercise_name, totalSeconds: seconds, startsAt, endsAt: startsAt + seconds * 1000 },
        });
      },

      endSetTimer: (seconds) => {
        const timer = get().setTimer;
        if (!timer) return;
        set({ setTimer: null });
        if (!seconds) return;
        const exercises = get().workout?.exercises ?? [];
        const e = exercises.findIndex((x) => x.sets.some((y) => y.clientId === timer.setId));
        if (e < 0) return;
        const i = exercises[e].sets.findIndex((y) => y.clientId === timer.setId);
        get().updateSet(e, i, { duration_seconds: seconds });
        if (!exercises[e].sets[i].is_completed) get().toggleSetComplete(e, i, true);
      },

      setWarmups: (exerciseIndex, warmups) => {
        const w = get().workout;
        const ex = w?.exercises[exerciseIndex];
        if (!w || !ex) return;
        const now = Date.now();
        const done = ex.sets.filter((s) => s.set_type === "warmup" && s.is_completed);
        const sets = [
          ...done,
          ...warmups.map(
            (x, i): WorkoutSet => ({
              clientId: `set-warm-${now}-${i}`,
              set_index: 0,
              set_type: "warmup",
              weight_kg: x.weight_kg,
              reps: x.reps,
              distance_km: null,
              duration_seconds: null,
              rpe: null,
              is_completed: false,
            })
          ),
          ...ex.sets.filter((s) => s.set_type !== "warmup"),
        ].map((s, i) => ({ ...s, set_index: i }));
        const next = w.exercises.slice();
        next[exerciseIndex] = { ...ex, sets, previous_sets: alignPrevious(ex.previous_sets, sets) };
        set({ workout: { ...w, exercises: next } });
        scheduleServerSync(get, set);
      },

      takeInstead: async (exerciseIndex, newEx) => {
        const before = get().workout?.exercises[exerciseIndex];
        if (!before) return;
        const previous = await previousSetsOf(newEx.id);
        const w = get().workout;
        // The list may have changed meanwhile
        const at = w?.exercises.findIndex((x) => x.clientId === before.clientId) ?? -1;
        if (!w || at < 0) return;
        const old = w.exercises[at];
        const done = old.sets.filter((s) => s.is_completed);
        // A new weight needs its own warm-up, so only working sets move over
        const open = old.sets.filter((s) => !s.is_completed && s.set_type !== "warmup");
        const sameKind = (newEx.tracking_type === "duration") === (old.tracking_type === "duration") && newEx.tracking_type !== "distance_duration";
        const before_ = previous.filter((p) => p.set_type !== "warmup");
        const sets = (open.length ? open : [old.sets[old.sets.length - 1]]).map((s, i): WorkoutSet => {
          const p = before_[done.length + i] ?? before_.at(-1);
          return {
            ...s,
            id: undefined,
            clientId: `set-take-${Date.now()}-${i}`,
            set_index: i,
            weight_kg: p?.weight_kg ?? null,
            reps: p?.reps ?? (sameKind ? s.reps : null),
            distance_km: p?.distance_km ?? null,
            duration_seconds: p?.duration_seconds ?? (sameKind ? s.duration_seconds : null),
            rpe: null,
            is_completed: false,
            completed_at: null,
          };
        });
        const taken: WorkoutExercise = {
          ...old,
          id: undefined,
          clientId: `ex-take-${Date.now()}`,
          exercise_id: newEx.id,
          exercise_slug: newEx.slug,
          exercise_name: newEx.name,
          primary_muscle: newEx.primary_muscle,
          secondary_muscles: newEx.secondary_muscles,
          equipment: newEx.equipment,
          tracking_type: newEx.tracking_type,
          image_urls: newEx.image_urls ?? [],
          notes: null,
          previous_sets: before_,
          sets,
        };
        const next = w.exercises.slice();
        next.splice(at, 1, ...(done.length ? [{ ...old, sets: done.map((s, i) => ({ ...s, set_index: i })) }] : []), taken);
        set({ workout: { ...w, exercises: next.map((x, i) => ({ ...x, order_index: i })) }, setTimer: null });
        scheduleServerSync(get, set);
      },

      startFromHistory: async (source) => {
        assertNoActiveWorkout(get().workout);
        const data = await openWorkout({ title: source.title });
        if (data.resumed) {
          // Another device has a workout open: show it instead of overwriting its sets.
          const open = ensureClientIds(data.workout);
          set({ workout: open, onlyHere: false, sheetOpen: true, restTimer: null, setTimer: null });
          throw new Error(`"${open.title}" was still in progress, so it was reopened.`);
        }
        const nowTs = Date.now();
        const seededExercises: WorkoutExercise[] = source.exercises.map((ex, i) => ({
          ...ex,
          id: undefined,
          notes: null,
          clientId: `ex-hist-${nowTs}-${i}`,
          order_index: i,
          previous_sets: ex.sets.map((s, j) => ({
            set_index: j,
            set_type: s.set_type,
            weight_kg: s.weight_kg,
            reps: s.reps,
            distance_km: s.distance_km,
            duration_seconds: s.duration_seconds,
            rpe: s.rpe,
          })),
          sets: ex.sets.map((s, j) => ({
            clientId: `set-hist-${nowTs}-${i}-${j}`,
            set_index: j,
            set_type: s.set_type,
            weight_kg: s.weight_kg,
            reps: s.reps,
            distance_km: s.distance_km,
            duration_seconds: s.duration_seconds,
            rpe: null,
            is_completed: false,
            completed_at: null,
          })),
        }));
        const nextWorkout: Workout = {
          ...data.workout,
          title: source.title,
          exercises: seededExercises,
        };
        set({
          workout: nextWorkout,
          onlyHere: data.onlyHere,
          unsent: data.onlyHere,
          sheetOpen: true,
          restTimer: null,
          setTimer: null,
          liveBpm: null,
          activeCaloriesKcal: 0,
          heartRateSamples: [],
        });
        if (isWearSyncSupported()) {
          void clearWearHeartRateSession();
        }
        scheduleServerSync(get, set);
        return nextWorkout;
      },

      finishWorkout: async (opts) => {
        let w = get().workout;
        if (!w) throw new Error("No active workout");
        if (syncTimeout) clearTimeout(syncTimeout);
        const updateRoutine = typeof opts === "boolean" ? opts : Boolean(opts?.updateRoutine);
        const isPrivate = typeof opts === "object" ? opts?.isPrivate : undefined;
        const gym = typeof opts === "object" ? opts?.gym : undefined;
        const photoUrl = typeof opts === "object" ? opts?.photoUrl : undefined;

        let samples = get().heartRateSamples;
        let deviceName = get().wearDeviceName;
        let activeCals = get().activeCaloriesKcal;

        if (isWearSyncSupported()) {
          const nativeHr = await getLatestWearHeartRate();
          if (nativeHr) {
            if (nativeHr.samples?.length > samples.length) {
              samples = nativeHr.samples;
            }
            if (nativeHr.deviceName && !deviceName) {
              deviceName = nativeHr.deviceName;
            }
            if (nativeHr.activeCaloriesKcal > activeCals) {
              activeCals = nativeHr.activeCaloriesKcal;
            }
          }
        }

        const now = Date.now();
        const ran = Math.max(1, Math.round((now - Date.parse(w.start_time)) / 1000));
        const elapsed = (typeof opts === "object" ? opts.durationSeconds : undefined) ?? ran;
        // Shorter: it ended earlier. Longer: it began earlier
        if (elapsed > ran) w = { ...w, start_time: new Date(now - elapsed * 1000).toISOString() };
        const endTime = new Date(elapsed < ran ? Date.parse(w.start_time) + elapsed * 1000 : now).toISOString();
        const body = {
          ...serializePayload(w),
          // Lets the server take it even if it never heard of this workout
          started_offline: { start_time: w.start_time, routine_id: w.routine_id },
          end_time: endTime,
          duration_seconds: elapsed,
          update_routine: updateRoutine,
          ...(isPrivate !== undefined ? { is_private: isPrivate } : {}),
          ...(gym !== undefined ? { gym } : {}),
          ...(photoUrl ? { photo_url: photoUrl } : {}),
          ...(samples.length > 0 ? { heart_rate_samples: samples } : {}),
          ...(activeCals > 0 ? { active_calories_kcal: Math.round(activeCals) } : {}),
          ...(deviceName ? { wear_device_name: deviceName } : {}),
        };
        const res = await sendFinishedWorkout<FinishResult>(
          w.id,
          body,
          finishedLocally(w, elapsed, endTime, { samples, activeCalories: activeCals, deviceName, gym })
        );
        // The plan chose this week's sets; they are no change to the routine
        if (w.block_week) res.routine_diff_detected = false;
        if (isWearSyncSupported()) {
          void notifyWearWorkoutFinished(w.id);
          void clearWearHeartRateSession();
        }
        set({
          workout: null,
          onlyHere: false,
          sheetOpen: false,
          restTimer: null,
          setTimer: null,
          lastSyncedAt: null,
          liveBpm: null,
          activeCaloriesKcal: 0,
          heartRateSamples: [],
        });
        return res;
      },

      discardWorkout: async () => {
        const w = get().workout;
        if (!w) return;
        if (syncTimeout) clearTimeout(syncTimeout);
        try {
          await apiDelete(`/api/v1/workouts/active/${w.id}`);
        } catch {
          // clear locally even if already deleted
        }
        if (isWearSyncSupported()) {
          void notifyWearWorkoutFinished(w.id);
          void clearWearHeartRateSession();
        }
        set({
          workout: null,
          onlyHere: false,
          sheetOpen: false,
          restTimer: null,
          setTimer: null,
          lastSyncedAt: null,
          liveBpm: null,
          activeCaloriesKcal: 0,
          heartRateSamples: [],
        });
      },

      clearLocal: () => {
        if (syncTimeout) clearTimeout(syncTimeout);
        set({
          workout: null,
          onlyHere: false,
          sheetOpen: false,
          restTimer: null,
          setTimer: null,
          lastSyncedAt: null,
          liveBpm: null,
          activeCaloriesKcal: 0,
          heartRateSamples: [],
        });
      },
    }),
    {
      name: "anvil-active-workout-v2",
      partialize: (state) => ({
        workout: state.workout,
        onlyHere: state.onlyHere,
        unsent: state.unsent,
        restTimer: state.restTimer,
        setTimer: state.setTimer,
        heartRateSamples: state.heartRateSamples,
        activeCaloriesKcal: state.activeCaloriesKcal,
        wearDeviceName: state.wearDeviceName,
      }),
    }
  )
);
