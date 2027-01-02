import { and, desc, eq, gte, inArray, isNull, or } from "drizzle-orm";
import { addDaysIsoDate, round2, type MealItem, type MealSlot } from "@anvil/shared";
import type { Database } from "../db/client.js";
import { foods, nutritionLogs, recipes } from "../db/schema.js";
import { recipeServings, servingsOf } from "./log-nutrients.js";

const DAYS = 90;
type Log = typeof nutritionLogs.$inferSelect;
type Food = typeof foods.$inferSelect;

export interface UsualFood {
  /** Ready to log, with the amount this person usually has */
  item: MealItem;
  food: Food | null;
  times: number;
  last_logged_date: string;
}

const logged = (l: Log) => ({ quantity: l.quantity, serving_size: l.servingSize, serving_unit: l.servingUnit });

/** The amount that was logged most often. Of several, the latest. Expects the newest entry first. */
export function usualAmount<T extends { quantity: number; servingSize: number; servingUnit: string }>(newestFirst: T[]): T {
  const count = new Map<string, { n: number; entry: T }>();
  for (const e of newestFirst) {
    const key = `${round2(e.quantity * e.servingSize)} ${e.servingUnit.toLowerCase()}`;
    const c = count.get(key);
    if (c) c.n++;
    else count.set(key, { n: 1, entry: e });
  }
  return [...count.values()].reduce((best, c) => (c.n > best.n ? c : best)).entry;
}

/** What someone tends to have at a meal: often and lately counts, and the same meal counts more than others. */
export async function usualFoods(db: Database, userId: string, slot: MealSlot, today: string, limit = 12): Promise<UsualFood[]> {
  const rows = await db
    .select()
    .from(nutritionLogs)
    .where(and(eq(nutritionLogs.userId, userId), gte(nutritionLogs.loggedDate, addDaysIsoDate(today, -DAYS))))
    .orderBy(desc(nutritionLogs.loggedDate), desc(nutritionLogs.loggedAt))
    .limit(4000);

  const groups = new Map<string, { logs: Log[]; score: number }>();
  for (const l of rows) {
    const key = l.foodId ?? l.recipeId ?? `name:${l.name.trim().toLowerCase()}`;
    const g = groups.get(key) ?? { logs: [], score: 0 };
    const age = Math.max(0, (Date.parse(today) - Date.parse(l.loggedDate)) / 86_400_000);
    g.score += (l.mealSlot === slot ? 4 : 1) * 0.5 ** (age / 30);
    g.logs.push(l);
    groups.set(key, g);
  }
  const top = [...groups.values()].sort((a, b) => b.score - a.score).slice(0, limit);

  const foodIds = top.flatMap((g) => g.logs[0].foodId ?? []);
  const recipeIds = top.flatMap((g) => g.logs[0].recipeId ?? []);
  const foodRows = foodIds.length
    ? await db.select().from(foods).where(and(inArray(foods.id, foodIds), or(isNull(foods.userId), eq(foods.userId, userId))))
    : [];
  const recipeRows = recipeIds.length
    ? await db.select().from(recipes).where(and(inArray(recipes.id, recipeIds), eq(recipes.userId, userId)))
    : [];

  return top.map(({ logs }) => {
    const here = logs.filter((l) => l.mealSlot === slot);
    const e = usualAmount(here.length ? here : logs);
    const food = foodRows.find((f) => f.id === e.foodId) ?? null;
    const recipe = recipeRows.find((r) => r.id === e.recipeId);
    const base = {
      entry_type: e.entryType,
      food_id: food?.id ?? null,
      recipe_id: recipe?.id ?? null,
      name: food?.name ?? recipe?.name ?? e.name,
      brand: food ? food.brand : e.brand,
    };
    let item: MealItem;
    if (food) {
      // With today's values of the food, in case they were corrected
      const n = servingsOf(logged(e), food);
      item = {
        ...base,
        quantity: Math.round(n * 1000) / 1000,
        serving_size: food.servingSize,
        serving_unit: food.servingUnit,
        calories_kcal: round2(food.caloriesKcal * n),
        protein_g: round2(food.proteinG * n),
        carbs_g: round2(food.carbsG * n),
        fat_g: round2(food.fatG * n),
        fiber_g: round2(food.fiberG * n),
        sugar_g: round2(food.sugarG * n),
        sodium_mg: round2(food.sodiumMg * n),
      };
    } else if (recipe) {
      const n = recipeServings(logged(e), recipe);
      item = {
        ...base,
        ...logged(e),
        calories_kcal: round2(recipe.caloriesPerServing * n),
        protein_g: round2(recipe.proteinPerServing * n),
        carbs_g: round2(recipe.carbsPerServing * n),
        fat_g: round2(recipe.fatPerServing * n),
        fiber_g: round2(recipe.fiberPerServing * n),
        sugar_g: round2(recipe.sugarPerServing * n),
        sodium_mg: round2(recipe.sodiumPerServing * n),
      };
    } else {
      item = {
        ...base,
        ...logged(e),
        calories_kcal: e.caloriesKcal,
        protein_g: e.proteinG,
        carbs_g: e.carbsG,
        fat_g: e.fatG,
        fiber_g: e.fiberG,
        sugar_g: e.sugarG,
        sodium_mg: e.sodiumMg,
      };
    }
    return { item, food, times: logs.length, last_logged_date: logs[0].loggedDate };
  });
}
