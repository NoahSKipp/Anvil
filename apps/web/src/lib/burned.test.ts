import { describe, expect, it } from "vitest";
import { burnedOn } from "./burned";

describe("burned calories line", () => {
  it("shows the best number there is", () => {
    const all = { active_calories_kcal: 300, burned_calories_kcal: 0, workout_burned_kcal: 200, total_burned_kcal: 2100, health_synced: true };
    expect(burnedOn(all)).toEqual({ kcal: 300, label: "kcal burned", note: "Not added to your goal" });
    expect(burnedOn({ ...all, active_estimated: true })?.note).toBe("Estimate, not in goal");
    expect(burnedOn({ ...all, burned_calories_kcal: 300 })?.note).toBe("Added to your goal");
    expect(burnedOn({ ...all, active_calories_kcal: 0 })?.kcal).toBe(200);
    expect(burnedOn({ ...all, active_calories_kcal: 0, workout_burned_kcal: 0 })).toEqual({ kcal: 2100, label: "kcal burned", note: "Total, also at rest" });
  });

  it("says zero when health sync has nothing yet, and nothing when it isn't connected", () => {
    expect(burnedOn({ active_calories_kcal: 0, health_synced: true })?.kcal).toBe(0);
    expect(burnedOn({ active_calories_kcal: 0, health_synced: false })).toBeNull();
    expect(burnedOn({})).toBeNull();
  });
});
