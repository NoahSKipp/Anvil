import { describe, expect, it } from "vitest";
import { expectedKcalPerDay, goalAdjustment } from "@anvil/shared";
import { burnedOn } from "./burned";

describe("burned calories line", () => {
  const all = { active_calories_kcal: 1200, burned_calories_kcal: 0, workout_burned_kcal: 200, total_burned_kcal: 3000, health_synced: true };

  it("leads with the total", () => {
    expect(burnedOn(all)).toEqual({ kcal: 3000, label: "kcal burned", note: `${(1200).toLocaleString()} active` });
    expect(burnedOn({ ...all, active_estimated: true })?.note).toMatch(/^about/);
    expect(burnedOn({ ...all, burned_calories_kcal: 300, goal_follows_burn: "on" })?.note).toMatch(/active\nGoal \+300$/);
    expect(burnedOn({ ...all, burned_calories_kcal: -200, goal_follows_burn: "on" })?.note).toMatch(/Goal −200$/);
    expect(burnedOn({ ...all, goal_follows_burn: "on" })?.note).toMatch(/Goal unchanged$/);
    expect(burnedOn({ ...all, active_calories_kcal: 0 })?.note).toBe("Total, also at rest");
  });

  it("falls back to active calories, then workouts", () => {
    expect(burnedOn({ ...all, total_burned_kcal: 0 })).toEqual({ kcal: 1200, label: "active kcal burned", note: "" });
    expect(burnedOn({ ...all, total_burned_kcal: 0, active_calories_kcal: 0 })?.kcal).toBe(200);
  });

  it("says zero when health sync has nothing yet, and nothing when it isn't connected", () => {
    expect(burnedOn({ active_calories_kcal: 0, health_synced: true })?.kcal).toBe(0);
    expect(burnedOn({ active_calories_kcal: 0, health_synced: false })).toBeNull();
    expect(burnedOn({})).toBeNull();
  });
});

describe("goal that follows what was burned", () => {
  const day = { resting: 1800, expected: 2700, lower: false };

  it("adds only what is above the usual day", () => {
    expect(goalAdjustment({ ...day, burned: 3000, hours: 24 })).toBe(300);
    expect(goalAdjustment({ ...day, burned: 2500, hours: 24 })).toBe(0);
    // The rest of the day counts as rest, so what was added stays
    expect(goalAdjustment({ ...day, burned: 2200, hours: 12 })).toBe(400);
    expect(goalAdjustment({ ...day, burned: 1500, hours: 12 })).toBe(0);
  });

  it("goes down only when wanted, behind the pace, and with a worn watch", () => {
    const lower = { ...day, lower: true };
    expect(goalAdjustment({ ...lower, burned: 2500, hours: 24 })).toBe(-200);
    expect(goalAdjustment({ ...lower, burned: 540, hours: 7 })).toBe(0);
    expect(goalAdjustment({ ...lower, burned: 1800, hours: 24 })).toBe(0);
    expect(goalAdjustment({ ...lower, burned: 0, hours: 24 })).toBe(0);
  });

  it("knows what the goal counts on", () => {
    const p = { sex: "male" as const, age: 30, height_cm: 180, weight_kg: 80, activity_level: "light" as const, training_day_kcal_delta: 200 };
    expect(expectedKcalPerDay(p, "default")).toBe(2448);
    expect(expectedKcalPerDay(p, "training")).toBe(2648);
    expect(expectedKcalPerDay(p, "rest")).toBe(2348);
  });
});
