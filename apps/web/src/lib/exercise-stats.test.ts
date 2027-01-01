import { expect, it } from "vitest";
import { bests, metricsFor, nextUp, sessionValue, type StatSession, type StatSet } from "./exercise-stats";

const set = (s: Partial<StatSet>): StatSet => ({
  set_type: "normal", weight_kg: null, reps: null, distance_km: null, duration_seconds: null, is_completed: true, ...s,
});
const lift = (w: number, r: number, more: Partial<StatSet> = {}) => set({ weight_kg: w, reps: r, estimated_1rm_kg: w * (1 + r / 30), set_volume_kg: w * r, ...more });
const session = (day: string, sets: StatSet[]): StatSession => ({ workout_id: day, performed_at: `${day}T18:00:00Z`, sets });

const sessions = [
  session("2026-12-20", [lift(80, 5), lift(200, 1, { set_type: "warmup" }), lift(90, 5, { is_completed: false })]),
  session("2026-12-10", [lift(70, 12), lift(80, 3)]),
  session("2026-02-01", [lift(85, 6)]),
];

it("finds the best set, leaving out warm-ups and open sets", () => {
  expect(sessionValue(sessions[0], "weight")).toMatchObject({ value: 80, set: { reps: 5 } });
  expect(sessionValue(sessions[1], "session_volume")).toEqual({ value: 1080, set: null });
  expect(sessionValue(session("2026-01-01", []), "weight")).toBeNull();
});

it("keeps the first day of a record, and can look at recent sessions only", () => {
  const all = bests(sessions, ["weight", "set_volume"]);
  expect(all.map((b) => [b.value, b.workout_id])).toEqual([[85, "2026-02-01"], [840, "2026-12-10"]]);
  const recent = bests(sessions, ["weight"], Date.parse("2026-12-01T00:00:00Z"));
  expect(recent[0]).toMatchObject({ value: 80, workout_id: "2026-12-10" });
});

it("picks what fits the kind of exercise", () => {
  expect(metricsFor("duration", [])[0]).toBe("duration");
  expect(metricsFor("assisted_bodyweight", sessions)).not.toContain("weight");
  expect(metricsFor("bodyweight_reps", [session("2026-01-01", [set({ reps: 8 })])])).toEqual(["reps", "session_reps"]);
  expect(metricsFor("bodyweight_reps", sessions)).toContain("weight");
});

it("names the next person to pass, also above a tie", () => {
  const row = (name: string, value: number) => ({ name, value, is_me: name === "me" });
  expect(nextUp([row("a", 120), row("b", 100), row("me", 85), row("c", 85)])).toMatchObject({ entry: { name: "b" }, gap: 15 });
  expect(nextUp([row("me", 85)])).toBeNull();
});
