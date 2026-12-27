import { expect, it } from "vitest";
import { weightToBeat, withPassed } from "./rep-records";

const at = (reps: number, weight_kg: number) => ({ reps, weight_kg, date: "2026-01-01" });
const records = [at(1, 110), at(5, 80), at(6, 90), at(10, 70)];

it("knows which records were passed by more reps", () => {
  expect(withPassed(records).map((r) => r.passed)).toEqual([false, true, false, false]);
});

it("finds the weight to beat for a rep count", () => {
  expect(weightToBeat(records, 5)?.weight_kg).toBe(90);
  expect(weightToBeat(records, 8)?.weight_kg).toBe(70);
  expect(weightToBeat(records, 12)).toBeNull();
  expect(weightToBeat(records, null)).toBeNull();
  expect(weightToBeat(undefined, 5)).toBeNull();
});
