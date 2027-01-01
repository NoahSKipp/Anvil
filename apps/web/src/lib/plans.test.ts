import { describe, expect, it } from "vitest";
import { CreateRoutineSchema } from "@anvil/shared";
import { SEED_EXERCISES } from "../../../api/src/db/exercises-data";
import { exerciseArtFolder } from "./exercise-art";
import { KIT, KIT_PRESETS, MOVES, PLANS, canDo, fillPlan, instead, isUsable, rankPlans, routineBody, weeklySets, type KitId } from "./plans";
import type { Exercise } from "./types";

const bySlug = new Map(
  SEED_EXERCISES.map((e) => [
    e.slug,
    { id: e.slug, slug: e.slug, name: e.name, primary_muscle: e.primaryMuscle, secondary_muscles: e.secondaryMuscles, equipment: e.equipment, tracking_type: e.trackingType } as unknown as Exercise,
  ])
);
const all = new Set<KitId>(KIT.map((k) => k.id));
const preset = (id: string) => KIT_PRESETS.find((p) => p.id === id)!.kit;

describe("training plans", () => {
  it("only names exercises that exist and have a drawing", () => {
    const slugs = [...Object.values(MOVES).flat(), ...PLANS.flatMap((p) => p.days.flatMap((d) => d.work.map((w) => w.replace("+", "").split(" ")[0]))).filter((s) => !(s in MOVES))];
    for (const s of new Set(slugs)) {
      expect(bySlug.has(s), s).toBe(true);
      expect(exerciseArtFolder(bySlug.get(s)!), s).not.toBeNull();
    }
  });

  it("knows what every exercise needs", () => {
    const free = new Set(["bodyweight", "other"]);
    for (const s of new Set(Object.values(MOVES).flat())) {
      if (canDo(s, new Set())) expect(free.has(bySlug.get(s)!.equipment), s).toBe(true);
    }
  });

  it("has a week that uses every day, with at least one rest day", () => {
    expect(new Set(PLANS.map((p) => p.id)).size).toBe(PLANS.length);
    for (const p of PLANS) {
      expect(p.week).toHaveLength(7);
      expect(p.week).toContain(null);
      expect(new Set(p.week.filter((w) => w !== null)).size, p.id).toBe(p.days.length);
      for (const d of p.days) expect(d.short.length).toBeLessThanOrEqual(5);
    }
  });

  it("fills every line in a full gym, never twice on one day, in a body the server takes", () => {
    for (const p of PLANS) {
      const f = fillPlan(p, bySlug, all);
      expect(f.missing, p.id).toBe(0);
      for (const d of f.days) {
        expect(new Set(d.items.map((i) => i.exercise.slug)).size, `${p.id} ${d.name}`).toBe(d.items.length);
        expect(d.minutes, `${p.id} ${d.name}`).toBeLessThanOrEqual(85);
        expect(CreateRoutineSchema.safeParse(routineBody(d, d.name, null, 0)).success).toBe(true);
      }
    }
  });

  it("gives every big muscle enough work, and none too much", () => {
    for (const p of PLANS) {
      const w = weeklySets(fillPlan(p, bySlug, all));
      const back = (w.upper_back ?? 0) + (w.lats ?? 0);
      const least = p.bodyweight || p.level === 0 ? 4 : 7;
      for (const [name, sets] of Object.entries({ chest: w.chest, back, quads: w.quads, rear: (w.hamstrings ?? 0) + (w.glutes ?? 0) })) {
        if (p.bodyweight && name === "back") continue;
        expect(sets ?? 0, `${p.id} ${name}`).toBeGreaterThanOrEqual(least);
        if (name === "chest" || name === "quads") expect(sets ?? 0, `${p.id} ${name}`).toBeLessThanOrEqual(24);
      }
    }
  });

  it("changes the exercises with the equipment", () => {
    const plan = PLANS.find((p) => p.id === "half-and-half")!;
    const first = (kit: KitId[]) => fillPlan(plan, bySlug, new Set(kit)).days[0].items[0].exercise.slug;
    expect([first(preset("gym")), first(preset("dumbbells")), first(preset("none"))]).toEqual(["barbell-bench-press", "dumbbell-bench-press", "push-up"]);
    for (const kit of KIT_PRESETS) {
      const plans = rankPlans(bySlug, { days: 3, goal: "fit", level: 0, kit: kit.kit });
      expect(plans.length, kit.id).toBeGreaterThanOrEqual(3);
      for (const f of plans) for (const d of f.days) for (const i of d.items) expect(canDo(i.exercise.slug, new Set(kit.kit)), i.exercise.slug).toBe(true);
    }
  });

  it("puts the plan that fits the wish first", () => {
    const first = (days: number, goal: "muscle" | "strength" | "fit", level: 0 | 1 | 2, kit = "gym") => rankPlans(bySlug, { days, goal, level, kit: preset(kit) })[0].plan.id;
    expect(first(3, "strength", 1)).toBe("heavy-iron");
    expect(first(4, "muscle", 1)).toBe("half-and-half");
    expect(first(6, "muscle", 2)).toBe("six-strikes");
    expect(first(3, "fit", 0, "none")).toBe("floor-work");
    // Without equipment the plans made for it come before others with holes in them
    expect(first(4, "muscle", 1, "none")).toBe("floor-work");
    expect(first(3, "muscle", 0, "none")).toBe("floor-work");
  });

  it("keeps the user's own pick and frees what it replaced", () => {
    const plan = PLANS[0];
    const f = fillPlan(plan, bySlug, all, { "0:0": "leg-press" });
    expect(f.days[0].items[0].exercise.slug).toBe("leg-press");
    expect(f.days[0].items[0].others.map((o) => o.slug)).toContain("barbell-back-squat");
    expect(f.days[2].items[0].exercise.slug).toBe("leg-press");
    expect(isUsable(f)).toBe(true);
  });
});

describe("machine taken", () => {
  const list = [...bySlug.values()];
  const names = (slug: string, kit = all, used: string[] = []) => instead(bySlug.get(slug)!, list, kit, new Set(used)).map((e) => e.slug);
  it("offers the same movement without the taken rack", () => {
    const got = names("barbell-back-squat");
    expect(got.slice(0, 3)).toEqual(["smith-machine-squat", "hack-squat", "leg-press"]);
    expect(got).not.toContain("barbell-front-squat");
    expect(names("lat-pulldown")[0]).toBe("assisted-pull-up");
  });
  it("respects the equipment and leaves out what is already in the workout", () => {
    expect(names("barbell-bench-press", new Set(preset("dumbbells")))[0]).toBe("dumbbell-bench-press");
    expect(names("barbell-bench-press", all, ["dumbbell-bench-press"])).not.toContain("dumbbell-bench-press");
  });
  it("finds something for the same muscle when no plan knows the exercise", () => {
    for (const e of list.filter((x) => x.equipment === "machine" || x.equipment === "cable")) {
      for (const o of instead(e, list, all, new Set())) expect(o.slug).not.toBe(e.slug);
      // The only exercise for its muscle
      if (e.slug !== "hip-adduction-machine") expect(instead(e, list, all, new Set()).length, e.slug).toBeGreaterThan(0);
    }
  });
});
