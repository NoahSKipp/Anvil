import { z } from "zod";

/** What a food can tell besides calories and macros. `daily` is the EU reference intake for adults. */
export const NUTRIENTS = [
  { key: "saturated_fat_g", label: "Saturated fat", unit: "g", daily: 20, limit: true },
  { key: "potassium_mg", label: "Potassium", unit: "mg", daily: 2000 },
  { key: "calcium_mg", label: "Calcium", unit: "mg", daily: 800 },
  { key: "magnesium_mg", label: "Magnesium", unit: "mg", daily: 375 },
  { key: "iron_mg", label: "Iron", unit: "mg", daily: 14 },
  { key: "zinc_mg", label: "Zinc", unit: "mg", daily: 10 },
  { key: "vitamin_a_ug", label: "Vitamin A", unit: "µg", daily: 800 },
  { key: "vitamin_c_mg", label: "Vitamin C", unit: "mg", daily: 80 },
  { key: "vitamin_d_ug", label: "Vitamin D", unit: "µg", daily: 5 },
  { key: "vitamin_b12_ug", label: "Vitamin B12", unit: "µg", daily: 2.5 },
  { key: "folate_ug", label: "Folate", unit: "µg", daily: 200 },
] as const satisfies readonly { key: string; label: string; unit: "g" | "mg" | "µg"; daily: number; limit?: boolean }[];

export type NutrientKey = (typeof NUTRIENTS)[number]["key"];
/** A nutrient that is missing is not known, which is not the same as 0. */
export type Nutrients = Partial<Record<NutrientKey, number>>;

const amount = z.number().min(0).max(1_000_000).optional();
export const NutrientsSchema = z.object(
  Object.fromEntries(NUTRIENTS.map((n) => [n.key, amount])) as Record<NutrientKey, typeof amount>
);

const tidy = (n: number) => Math.round(n * 1000) / 1000;

export function scaleNutrients(n: Nutrients | null | undefined, factor: number): Nutrients | null {
  if (!n || !Number.isFinite(factor)) return null;
  const out: Nutrients = {};
  for (const { key } of NUTRIENTS) if (typeof n[key] === "number") out[key] = tidy(n[key] * factor);
  return Object.keys(out).length ? out : null;
}

/** Adds up what is known. */
export function sumNutrients(all: (Nutrients | null | undefined)[]): Nutrients | null {
  const out: Nutrients = {};
  for (const n of all) for (const { key } of NUTRIENTS) if (typeof n?.[key] === "number") out[key] = tidy((out[key] ?? 0) + n[key]);
  return Object.keys(out).length ? out : null;
}

/** Labels list salt, which is 2.5 times the sodium in it. */
export const saltG = (sodiumMg: number) => Math.round((sodiumMg * 2.5) / 10) / 100;
export const sodiumFromSalt = (salt: number) => Math.round(salt * 4000) / 10;
