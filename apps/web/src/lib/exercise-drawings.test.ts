import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { DRAWN_SLUGS, exerciseDrawing } from "./exercise-drawings";
import { SEED_EXERCISES } from "../../../api/src/db/exercises-data";

const CATEGORIES = ["cardio", "full_body"];

describe("exercise drawings", () => {
  it("colours exactly the muscles the exercise lists", () => {
    const bySlug = new Map(SEED_EXERCISES.map((e) => [e.slug, e]));
    for (const slug of DRAWN_SLUGS) {
      const ex = bySlug.get(slug)!;
      const d = exerciseDrawing(ex)!;
      const listed = [ex.primaryMuscle, ...ex.secondaryMuscles].filter((m) => !CATEGORIES.includes(m));
      expect([...d.main, ...d.also].sort(), slug).toEqual([...listed].sort());
      if (!CATEGORIES.includes(ex.primaryMuscle)) expect(d.main, slug).toContain(ex.primaryMuscle);
    }
  });

  it("has a file for every frame", () => {
    for (const slug of DRAWN_SLUGS)
      for (const f of exerciseDrawing({ slug, name: slug })!.frames) expect(existsSync(resolve(__dirname, "../../public", `.${f}`)), f).toBe(true);
  });

  it("finds a drawing by name and leaves unknown exercises alone", () => {
    expect(exerciseDrawing({ name: "Barbell Bench Press" })?.frames[0]).toMatch(/barbell-bench-press-1\.svg$/);
    expect(exerciseDrawing({ name: "Assault Air Bike" })?.frames[0]).toMatch(/assault-bike-1\.svg$/);
    expect(exerciseDrawing({ name: "Constructor" })).toBeNull();
  });
});
