import { describe, expect, it } from "vitest";
import { mondayOf, planAhead, weekTraining } from "./widget-data";
import type { Routine, RoutineRotation, Workout } from "./types";

const routine = (id: string, name: string) =>
  ({ id, name, exercises: ["Squat", "Leg Press"].map((exercise_name) => ({ exercise_name, sets: [{}, {}] })) }) as unknown as Routine;
const trained = (date: string, seconds = 3600) =>
  ({ status: "completed", start_time: `${date}T10:00:00.000Z`, time_zone: "UTC", duration_seconds: seconds }) as unknown as Workout;
const routines = [routine("a", "Push"), routine("b", "Pull")];
const rotation: RoutineRotation = {
  slots: [{ routine_id: "a" }, { routine_id: null }, { routine_id: "b" }],
  anchor_date: "2026-12-14",
  anchor_index: 0,
  reset: { enabled: false, type: "weekly", weekday: 0, idle_days: 7 },
};

describe("next up widget", () => {
  it("shows the routine that waits, however many days pass", () => {
    const plan = planAhead(rotation, routines, [], "2026-12-14");
    expect(plan).toHaveLength(7);
    expect(plan[0]).toMatchObject({ kind: "train", routineId: "a", name: "Push", exercises: 2, sets: 4, preview: "Squat · Leg Press", position: 1, total: 3, nextName: "" });
    expect(plan[6]).toMatchObject({ date: "2026-12-20", kind: "train", name: "Push" });
  });

  it("moves past the rest day on its own once today is done", () => {
    const plan = planAhead(rotation, routines, [trained("2026-12-14")], "2026-12-14");
    expect(plan.map((d) => d.kind).slice(0, 3)).toEqual(["done", "rest", "train"]);
    expect(plan[0].nextName).toBe(""); // a rest day follows
    expect(plan[1].nextName).toBe("Pull");
    expect(plan[2]).toMatchObject({ date: "2026-12-16", name: "Pull" });
  });

  it("names the routine that really comes next after today's workout", () => {
    const noRest = { ...rotation, slots: [{ routine_id: "a" }, { routine_id: "b" }, { routine_id: null }] };
    expect(planAhead(noRest, routines, [trained("2026-12-14")], "2026-12-14")[0]).toMatchObject({ kind: "done", nextName: "Pull" });
  });

  it("copes with a deleted routine and no plan at all", () => {
    expect(planAhead(rotation, [], [], "2026-12-14")[0]).toMatchObject({ kind: "unknown", routineId: "" });
    expect(planAhead(null, routines, [], "2026-12-14")).toEqual([]);
  });
});

describe("week widget", () => {
  it("adds up each day from Monday", () => {
    expect(mondayOf("2026-12-27")).toBe("2026-12-21");
    const week = weekTraining([trained("2026-12-20"), trained("2026-12-21"), trained("2026-12-21", 600), trained("2026-12-27", 0)], "2026-12-27");
    expect(week).toEqual({ start: "2026-12-21", seconds: [4200, 0, 0, 0, 0, 0, 60], workouts: 3 });
  });
});
