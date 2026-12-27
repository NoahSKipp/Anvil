import { expect, it } from "vitest";
import { streakText, type WorkoutStreak } from "./streak";

const base: WorkoutStreak = { weeks: 5, longest: 9, days: [0], today: 0, extended: true, workouts: 1 };

it("speaks about what just happened", () => {
  expect(streakText({ ...base, weeks: 1, longest: 1 })).toMatchObject({ headline: "week streak" });
  expect(streakText(base).headline).toBe("weeks in a row");
  expect(streakText({ ...base, weeks: 12, longest: 12 }).line).toContain("milestone");
  expect(streakText({ ...base, weeks: 9 }).line).toContain("longest streak");
  expect(streakText({ ...base, extended: false, workouts: 3 }).line).toContain("Workout 3 this week");
});
