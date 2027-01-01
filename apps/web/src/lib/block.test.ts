import { describe, expect, it } from "vitest";
import { alignPrevious, blockState, forWeek, perWeekOf } from "./block";
import type { PreviousSet, TrainingBlock, Workout, WorkoutSet } from "./types";

const block: TrainingBlock = { weeks: 4, per_week: 3, start_date: "2026-12-07", start_week: 0 };
const days = (n: number) => new Set(Array.from({ length: n }, (_, i) => `2026-12-${String(7 + i).padStart(2, "0")}`));
const set = (set_type: string, weight_kg: number | null = 50) => ({ set_type, weight_kg, reps: 8, set_index: 0, is_completed: false, clientId: "x" }) as WorkoutSet;
const workout = (sets: number[]) => ({ exercises: sets.map((n) => ({ sets: [set("warmup"), ...Array.from({ length: n }, () => set("normal"))] })) }) as unknown as Workout;
const counts = (w: Workout) => w.exercises.map((e) => e.sets.length - 1);

describe("plan over several weeks", () => {
  it("moves on with workouts, not with the calendar", () => {
    expect(blockState(block, days(0))).toMatchObject({ kind: "groove", week: 0, of: 4, done: 0, round: 1 });
    expect(blockState(block, days(4))).toMatchObject({ kind: "build", week: 1, done: 1 });
    expect(blockState(block, days(9))).toMatchObject({ kind: "easy", week: 3, done: 0 });
    expect(blockState(block, days(12))).toMatchObject({ kind: "groove", week: 0, round: 2 });
  });
  it("ignores workouts before the start and can begin in a later week", () => {
    expect(blockState(block, new Set(["2026-12-01", "2026-12-06"]))).toMatchObject({ week: 0, done: 0 });
    expect(blockState({ ...block, start_week: 2 }, days(3))).toMatchObject({ kind: "easy", week: 3 });
  });
  it("adds sets in hard weeks and halves them in the easy one", () => {
    const at = (kind: "groove" | "build" | "push" | "easy") => counts(forWeek(workout([3, 3, 4, 2, 1]), { kind, week: 0, of: 4, done: 0, perWeek: 3, round: 1 }));
    expect(at("groove")).toEqual([3, 3, 4, 2, 1]);
    expect(at("build")).toEqual([4, 4, 4, 2, 1]);
    expect(at("push")).toEqual([4, 4, 5, 3, 1]);
    expect(at("easy")).toEqual([2, 2, 2, 1, 1]);
  });
  it("knows how often a cycle trains in a week", () => {
    const r = { routine_id: "a" };
    const o = { routine_id: null };
    expect(perWeekOf([r, o, r, o, r, o, o])).toBe(3);
    expect(perWeekOf([r, r, o])).toBe(5);
    expect(perWeekOf([r, r])).toBe(3);
  });
});

describe("last time next to new warm-up sets", () => {
  it("stays beside the right working set", () => {
    const prev = [{ set_type: "normal", weight_kg: 100 }, { set_type: "normal", weight_kg: 90 }] as PreviousSet[];
    const lined = alignPrevious(prev, [set("warmup"), set("warmup"), set("normal"), set("normal")]);
    expect(lined.map((p) => p.weight_kg)).toEqual([null, null, 100, 90]);
    expect(alignPrevious(lined, [set("normal"), set("normal")]).map((p) => p.weight_kg)).toEqual([100, 90]);
  });
});
