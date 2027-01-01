import { describe, expect, it } from "vitest";
import { warmupSets } from "./warmup";

const kg = { unit: "kg" as const, base: 20, plates: [25, 20, 15, 10, 5, 2.5, 1.25], step: 2.5 };

describe("warm-up sets", () => {
  it("only names weights the plates can make", () => {
    expect(warmupSets({ ...kg, work: 100, length: "normal" })).toEqual([{ weight: 40, reps: 8 }, { weight: 60, reps: 5 }, { weight: 80, reps: 3 }]);
    expect(warmupSets({ ...kg, work: 100, length: "long", plates: [20, 10] }).map((s) => s.weight)).toEqual([20, 40, 60, 80]);
  });
  it("leaves out steps that are too light or too close to the working weight", () => {
    const light = warmupSets({ ...kg, work: 30, length: "long" }).map((s) => s.weight);
    expect(light[0]).toBe(20);
    expect(light).toEqual([...new Set(light)].sort((a, b) => a - b));
    expect(Math.max(...light)).toBeLessThan(28.5);
    expect(warmupSets({ ...kg, work: 20, length: "long" })).toEqual([]);
    expect(warmupSets({ ...kg, work: 0, length: "normal" })).toEqual([]);
  });
  it("goes in steps without plates and from the machine's own weight", () => {
    expect(warmupSets({ unit: "kg", work: 30, length: "normal", base: 0, plates: null, step: 2 }).map((s) => s.weight)).toEqual([12, 18, 24]);
    expect(warmupSets({ unit: "kg", work: 65, length: "quick", base: 15, plates: null, step: 5 }).map((s) => s.weight)).toEqual([35, 50]);
  });
});
