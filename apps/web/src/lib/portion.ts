import type { FoodItem } from "./types";
import { apiPost } from "./api";

const MACROS = ["calories_kcal", "protein_g", "carbs_g", "fat_g", "fiber_g", "sugar_g", "sodium_mg"] as const;
type Macros = Record<(typeof MACROS)[number], number>;

/** Without the tail that dividing and multiplying leaves behind */
const tidy = (n: number) => Math.round(n * 10_000) / 10_000;

/** Nutrition given for one amount, worked out for another: 44 kcal per 100 ml are 220 in 500 ml. */
export function forPortion<T extends Partial<Macros>>(values: T, per: number, portion: number): T {
  const out = { ...values };
  for (const key of MACROS) {
    const v = values[key];
    if (v !== undefined) (out as Partial<Macros>)[key] = tidy((v * portion) / per);
  }
  return out;
}

export const isMeasured = (unit: string) => ["g", "ml"].includes(unit.trim().toLowerCase());

/** Labels give values per 100; anything else is counted by the serving. */
export const labelAmount = (food: Pick<FoodItem, "serving_size" | "serving_unit">) => (isMeasured(food.serving_unit) ? 100 : food.serving_size);

export type FoodValues = Pick<FoodItem, "serving_size" | "serving_unit" | "calories_kcal" | "protein_g" | "carbs_g" | "fat_g">;

/** Saves own values for a food. For a shared one the server keeps a personal copy. */
export async function saveFood(id: string, v: FoodValues): Promise<FoodItem> {
  return (await apiPost<{ food: FoodItem }>(`/api/v1/foods/${id}/correct`, v)).food;
}

/** Another portion size with the same nutrition per gram. */
export function setPortion(food: FoodItem, portion: number): Promise<FoodItem> {
  const { calories_kcal, protein_g, carbs_g, fat_g } = forPortion(food, food.serving_size, portion);
  return saveFood(food.id, { serving_size: portion, serving_unit: food.serving_unit, calories_kcal, protein_g, carbs_g, fat_g });
}
