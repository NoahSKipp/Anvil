/**
 * Anvil's own exercise drawings in public/exercise-drawings (CC BY-SA 4.0; the credit stands in
 * Settings > Credits). Two frames per exercise, one for holds, with the trained muscles coloured.
 * `name` is only there where the exercise's name differs from its slug.
 */
import type { MuscleGroup } from "@anvil/shared";
import index from "./exercise-drawings.json";
import { slugify } from "./exercise-art";

export interface ExerciseDrawing {
  frames: string[];
  /** Coloured in full, and the ones that help */
  main: MuscleGroup[];
  also: MuscleGroup[];
}

type Entry = { name?: string; frames: number; main: string[]; also: string[] };
const INDEX = index as Record<string, Entry>;
const BY_NAME = new Map(Object.entries(INDEX).flatMap(([slug, e]) => (e.name ? [[e.name, slug] as const] : [])));

export const DRAWN_SLUGS = Object.keys(INDEX);
/** The drawings are made for a dark ground, in light mode too. */
export const DRAWING_GROUND = "#22282b";
export const DRAWING_COLORS = { main: "#ff6b3d", also: "#9c5038", body: "#4b565c" };

/** By slug, or by name for posts and for exercises people made themselves. */
export function exerciseDrawing(ex: { slug?: string | null; name: string }): ExerciseDrawing | null {
  const n = slugify(ex.name);
  const slug = [ex.slug ?? "", BY_NAME.get(n) ?? "", n].find((s) => Object.hasOwn(INDEX, s));
  if (!slug) return null;
  const e = INDEX[slug];
  const base = import.meta.env.BASE_URL ?? "/";
  return {
    frames: Array.from({ length: e.frames }, (_, i) => `${base}exercise-drawings/${slug}-${i + 1}.svg`),
    main: e.main as MuscleGroup[],
    also: e.also as MuscleGroup[],
  };
}

/** Main and helping muscles of an exercise. Ours may have several main ones, as coloured in the drawing. */
export function trainedMuscles(ex: { slug?: string | null; primary_muscle: MuscleGroup; secondary_muscles: MuscleGroup[] }) {
  const own = ex.slug && Object.hasOwn(INDEX, ex.slug) ? INDEX[ex.slug] : null;
  if (own) return { main: own.main as MuscleGroup[], also: own.also as MuscleGroup[] };
  return { main: [ex.primary_muscle], also: ex.secondary_muscles.filter((m) => m !== ex.primary_muscle) };
}
