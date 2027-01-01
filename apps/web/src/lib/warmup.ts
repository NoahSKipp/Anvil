import { calculatePlates, type WeightUnit } from "@anvil/shared";

export type WarmupLength = "quick" | "normal" | "long";

/** Share of the working weight and reps. 0 is the empty bar. */
const STEPS: Record<WarmupLength, Array<[number, number]>> = {
  quick: [[0.5, 8], [0.75, 4]],
  normal: [[0.4, 8], [0.6, 5], [0.8, 3]],
  long: [[0, 10], [0.4, 8], [0.6, 5], [0.75, 3], [0.9, 1]],
};

export interface WarmupSet {
  /** Total weight in the display unit */
  weight: number;
  reps: number;
}

/**
 * Warm-up sets that can really be loaded: a bar takes the plates you own, everything else goes in
 * steps. Steps that end up at the same weight, or too close to the working weight, are left out.
 */
export function warmupSets(opts: {
  work: number;
  length: WarmupLength;
  unit: WeightUnit;
  /** Weight of the empty bar or machine */
  base: number;
  /** Plates at hand; null when nothing is loaded with plates */
  plates: number[] | null;
  step: number;
}): WarmupSet[] {
  const { work, base, plates, step, unit } = opts;
  const load = (w: number) => {
    if (plates) return calculatePlates(w, base, unit, plates).achievableWeight;
    return Math.round((base + Math.max(0, Math.round((w - base) / step)) * step) * 100) / 100;
  };
  const out: WarmupSet[] = [];
  for (const [share, reps] of STEPS[opts.length]) {
    if (share === 0 && !(plates && base > 0)) continue;
    const weight = share === 0 ? base : load(work * share);
    if (weight <= 0 || weight > work * 0.95 || weight <= (out.at(-1)?.weight ?? 0)) continue;
    out.push({ weight, reps });
  }
  return out;
}
