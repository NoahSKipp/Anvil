import type { MealItem, MealSlot } from "@anvil/shared";
import { apiPost } from "./api";
import { maybeAutoWriteNutrition } from "./health-connect";
import type { FoodItem, NutritionLogEntry, Recipe } from "./types";

const VALUES = ["calories_kcal", "protein_g", "carbs_g", "fat_g", "fiber_g", "sugar_g", "sodium_mg"] as const;
// Two decimals would be too coarse for a food whose serving is a single gram
const round4 = (n: number) => Math.round(n * 10_000) / 10_000;
const round3 = (n: number) => Math.round(n * 1000) / 1000;

/** The same item in another amount. */
export function withQuantity(item: MealItem, quantity: number): MealItem {
  const out = { ...item, quantity: round3(quantity) };
  for (const v of VALUES) out[v] = round4((item[v] / item.quantity) * quantity);
  return out;
}

export function fromFood(f: FoodItem, servings = 1): MealItem {
  const out = {
    entry_type: "food" as const,
    food_id: f.id,
    recipe_id: null,
    name: f.name,
    brand: f.brand,
    quantity: round3(servings),
    serving_size: f.serving_size,
    serving_unit: f.serving_unit,
  } as MealItem;
  for (const v of VALUES) out[v] = round4(f[v] * servings);
  return out;
}

/** One serving of a recipe. When the cooked weight is known, in grams. */
export function fromRecipe(r: Recipe): MealItem {
  const weight = r.cooked_weight_g ? Math.round((r.cooked_weight_g / r.servings) * 10) / 10 : 0;
  return {
    entry_type: "recipe",
    food_id: null,
    recipe_id: r.id,
    name: r.name,
    brand: null,
    quantity: 1,
    serving_size: weight || 1,
    serving_unit: weight ? "g" : "serving",
    calories_kcal: r.calories_per_serving,
    protein_g: r.protein_per_serving,
    carbs_g: r.carbs_per_serving,
    fat_g: r.fat_per_serving,
    fiber_g: r.fiber_per_serving,
    sugar_g: r.sugar_per_serving,
    sodium_mg: r.sodium_per_serving,
  };
}

export function fromEntry(e: NutritionLogEntry): MealItem {
  const out = {
    entry_type: e.entry_type,
    food_id: e.food_id ?? null,
    recipe_id: e.recipe_id ?? null,
    name: e.name,
    brand: e.brand ?? null,
    quantity: e.quantity,
    serving_size: e.serving_size,
    serving_unit: e.serving_unit,
  } as MealItem;
  for (const v of VALUES) out[v] = e[v];
  return out;
}

export const itemKey = (i: MealItem) => i.food_id ?? i.recipe_id ?? `name:${i.name.trim().toLowerCase()}`;

export const kcalOf = (items: Pick<MealItem, "calories_kcal">[]) => Math.round(items.reduce((s, i) => s + i.calories_kcal, 0));

export const foodCount = (n: number) => `${n} ${n === 1 ? "food" : "foods"}`;

/** "80 g", "2 servings", "3 × 1 slice" */
export function amountText(i: Pick<MealItem, "quantity" | "serving_size" | "serving_unit">): string {
  const unit = i.serving_unit.trim();
  const show = (n: number) => String(Math.round(n * 10) / 10);
  if (["g", "ml"].includes(unit.toLowerCase())) return `${show(i.quantity * i.serving_size)} ${unit}`;
  if (i.serving_size === 1) return unit === "serving" ? `${show(i.quantity)} ${i.quantity === 1 ? "serving" : "servings"}` : `${show(i.quantity)} × ${unit}`;
  return `${show(i.quantity)} × ${show(i.serving_size)} ${unit}`;
}

/** Logs everything in one go; `slotOf` lets each item keep its own meal. */
export async function logItems(items: MealItem[], date: string, slotOf: MealSlot | ((item: MealItem, index: number) => MealSlot)): Promise<void> {
  const entries = items.map((item, i) => ({ ...item, logged_date: date, meal_slot: typeof slotOf === "string" ? slotOf : slotOf(item, i) }));
  // The server takes 50 at once
  for (let i = 0; i < entries.length; i += 50) await apiPost("/api/v1/nutrition/logs", { entries: entries.slice(i, i + 50) });
  void (async () => {
    for (const e of entries) {
      await maybeAutoWriteNutrition({
        date,
        name: e.name,
        mealSlot: e.meal_slot,
        calories: e.calories_kcal,
        protein: e.protein_g,
        carbs: e.carbs_g,
        fat: e.fat_g,
        fiber: e.fiber_g,
        sugar: e.sugar_g,
        sodiumMg: e.sodium_mg,
      });
    }
  })();
}
