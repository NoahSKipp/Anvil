import { expect, it } from "vitest";
import { plateauAdvice, plateauText, type Plateau } from "./plateau";

const base: Plateau = {
  exercise_id: "x", exercise_name: "Bench", status: "flat", weeks: 7, sessions: 9, best_kg: 116, best_at: "2026-11-08T10:00:00Z", change_pct: 0.4, signs: [],
};

it("gives at most three changes, the most direct first", () => {
  const signs = ["protein", "sleep", "sets", "load", "rest"].map((id) => ({ id, value: 90 }));
  expect(plateauAdvice({ ...base, signs }).change.map((a) => a.id)).toEqual(["rest", "load", "sets"]);
  expect(plateauAdvice(base).change).toEqual([]);
  expect(plateauAdvice({ ...base, signs: [{ id: "from a newer server", value: 1 }] }).change).toEqual([]);
});

it("words numbers readably and always names a source", () => {
  const signs = [{ id: "rest", value: 95 }, { id: "sleep", value: 345 }, { id: "weight_loss", value: 2.4 }];
  const { change, know } = plateauAdvice({ ...base, status: "declining", change_pct: -6.2, signs });
  expect(change[0].text).toContain("1:35");
  expect(change[1].text).toContain("5 h 45 min");
  expect(know.map((a) => a.id)).toEqual(["weight_loss", "deload"]);
  for (const a of [...change, ...know]) expect(a.source.url).toMatch(/^https:/);
  expect(plateauText({ ...base, status: "declining", change_pct: -6.2 }, "kg").text).toContain("about 6%");
});

it("speaks the effort scale the person logs in", () => {
  const p = { ...base, signs: [{ id: "hard", value: 9.6 }] };
  expect(plateauAdvice(p, "rir").change[0].text).toContain("RIR 0.4,");
  expect(plateauAdvice(p, "rpe").change[0].text).toContain("RPE 9.6,");
});
