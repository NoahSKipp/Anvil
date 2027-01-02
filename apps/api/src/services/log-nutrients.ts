import { and, eq, inArray, isNull, or } from "drizzle-orm";
import { scaleNutrients, type Nutrients } from "@anvil/shared";
import type { Database } from "../db/client.js";
import { foods, recipes } from "../db/schema.js";

export const isUuid = (s: string | null | undefined): s is string => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(s ?? "");

interface Logged {
  food_id?: string | null;
  recipe_id?: string | null;
  quantity: number;
  serving_size: number;
  serving_unit: string;
}

export interface LogSource {
  foodId: string | null;
  recipeId: string | null;
  nutrients: Nutrients | null;
}

const sameUnit = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** How many servings of a food an amount is, also when its serving size has changed since. */
export function servingsOf(entry: Logged, food: Pick<typeof foods.$inferSelect, "servingSize" | "servingUnit">): number {
  return sameUnit(entry.serving_unit, food.servingUnit) && food.servingSize > 0
    ? (entry.quantity * entry.serving_size) / food.servingSize
    : entry.quantity;
}

/** The same for a recipe, which is logged by the serving or, with its cooked weight, by the gram. */
export function recipeServings(entry: Logged, r: Pick<typeof recipes.$inferSelect, "servings" | "cookedWeightG">): number {
  const amount = entry.quantity * entry.serving_size;
  if (!sameUnit(entry.serving_unit, "g")) return amount;
  return r.cookedWeightG ? (amount / r.cookedWeightG) * r.servings : entry.quantity;
}

/**
 * Where each entry comes from and what else is known about it. A food or recipe that is gone
 * (a saved meal can outlive it) or belongs to someone else is left out.
 */
export async function logSources(db: Database, userId: string, entries: Logged[]): Promise<LogSource[]> {
  const foodIds = [...new Set(entries.map((e) => e.food_id).filter(isUuid))];
  const recipeIds = [...new Set(entries.map((e) => e.recipe_id).filter(isUuid))];
  const foodRows = foodIds.length
    ? await db.select().from(foods).where(and(inArray(foods.id, foodIds), or(isNull(foods.userId), eq(foods.userId, userId))))
    : [];
  const recipeRows = recipeIds.length
    ? await db.select().from(recipes).where(and(inArray(recipes.id, recipeIds), eq(recipes.userId, userId)))
    : [];
  return entries.map((e) => {
    const food = foodRows.find((f) => f.id === e.food_id?.toLowerCase());
    const recipe = recipeRows.find((r) => r.id === e.recipe_id?.toLowerCase());
    return {
      foodId: food?.id ?? null,
      recipeId: recipe?.id ?? null,
      nutrients: food
        ? scaleNutrients(food.nutrients, servingsOf(e, food))
        : recipe
          ? scaleNutrients(recipe.nutrientsPerServing, recipeServings(e, recipe))
          : null,
    };
  });
}
