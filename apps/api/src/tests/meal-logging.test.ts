import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import { eq } from "drizzle-orm";
import { addDaysIsoDate, todayIsoDate } from "@anvil/shared";
import { buildApp } from "../app.js";
import { closeDb, getDb } from "../db/client.js";
import { runMigrations } from "../db/migrate.js";
import { seedDatabase } from "../db/seed.js";
import { recipes, users } from "../db/schema.js";
import { parseOffProduct, searchUsdaFoods } from "../services/food-providers.js";

let app: FastifyInstance;
const userIds: string[] = [];
const today = todayIsoDate();
const day = (back: number) => addDaysIsoDate(today, -back);

beforeAll(async () => {
  await runMigrations();
  await seedDatabase();
  app = await buildApp({ logger: false });
  await app.ready();
});
afterAll(async () => {
  for (const id of userIds) {
    await getDb().delete(recipes).where(eq(recipes.userId, id));
    await getDb().delete(users).where(eq(users.id, id));
  }
  await app.close();
  await closeDb();
});

async function person(tag: string) {
  const r = await app.inject({
    method: "POST",
    url: "/api/v1/auth/register",
    payload: { email: `ml-${tag}-${Date.now()}@anvil.local`, password: "StrongPassword123!", display_name: tag },
  });
  userIds.push(r.json().user.id);
  const headers = { Authorization: `Bearer ${r.json().token}` };
  return async (method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", url: string, payload?: object) => {
    const res = await app.inject({ method, url: `/api/v1${url}`, headers, ...(payload ? { payload } : {}) });
    return { status: res.statusCode, body: res.json() };
  };
}

const oats = { name: "Oats", serving_size: 50, calories_kcal: 185, protein_g: 6.5, carbs_g: 30, fat_g: 3.5, nutrients: { iron_mg: 2, saturated_fat_g: 0.6 } };
const entry = (food: { id: string; name: string }, more: object) => ({
  food_id: food.id, name: food.name, serving_size: 50, serving_unit: "g", calories_kcal: 185, ...more,
});

describe("usual foods", () => {
  it("knows what someone has at a meal, and how much of it", async () => {
    const call = await person("usual");
    const food = (await call("POST", "/foods", oats)).body.food;
    const log = (back: number, slot: string, quantity: number, more = {}) =>
      call("POST", "/nutrition/logs", entry(food, { logged_date: day(back), meal_slot: slot, quantity, calories_kcal: 185 * quantity, ...more }));
    await log(4, "breakfast", 1.6);
    await log(3, "breakfast", 1.6);
    await log(1, "breakfast", 1);
    await log(1, "dinner", 3);
    for (const b of [1, 2]) {
      await call("POST", "/nutrition/logs", { logged_date: day(b), meal_slot: "lunch", entry_type: "quick_add", name: "Canteen", calories_kcal: 700 });
    }

    const breakfast = (await call("GET", "/nutrition/usual?slot=breakfast")).body.items;
    expect(breakfast[0]).toMatchObject({ times: 4, food: { id: food.id }, item: { food_id: food.id, quantity: 1.6, calories_kcal: 296 } });
    const lunch = (await call("GET", "/nutrition/usual?slot=lunch")).body.items;
    expect(lunch[0]).toMatchObject({ food: null, times: 2, item: { name: "Canteen", entry_type: "quick_add", calories_kcal: 700 } });

    // The same amount of food after its serving size was changed
    await call("POST", `/foods/${food.id}/correct`, { serving_size: 100, serving_unit: "g", calories_kcal: 370, protein_g: 13, carbs_g: 60, fat_g: 7 });
    const after = (await call("GET", "/nutrition/usual?slot=breakfast")).body.items;
    expect(after[0].item).toMatchObject({ quantity: 0.8, serving_size: 100, calories_kcal: 296 });
  });
});

describe("saved meals", () => {
  it("can be saved, changed, logged and deleted, only by their owner", async () => {
    const call = await person("meal");
    const other = await person("other");
    const food = (await call("POST", "/foods", oats)).body.food;
    const items = [entry(food, { quantity: 2 }), { entry_type: "quick_add", name: "Coffee", calories_kcal: 5 }];
    const saved = await call("POST", "/meals", { name: " Usual breakfast ", items });
    expect(saved.status).toBe(201);
    const meal = saved.body.meal;
    expect(meal).toMatchObject({ name: "Usual breakfast", items: [{ food_id: food.id, quantity: 2 }, { name: "Coffee", quantity: 1 }] });

    expect((await other("GET", "/meals")).body.meals).toEqual([]);
    expect((await other("PUT", `/meals/${meal.id}`, { name: "Mine", items })).status).toBe(404);
    expect((await other("DELETE", `/meals/${meal.id}`)).status).toBe(404);

    const changed = await call("PUT", `/meals/${meal.id}`, { name: "Oats", items: items.slice(0, 1) });
    expect(changed.body.meal).toMatchObject({ name: "Oats", items: [{ name: "Oats" }] });

    // A meal outlives the food it was made from
    await call("DELETE", `/foods/${food.id}`);
    const logs = await call("POST", "/nutrition/logs", { entries: meal.items.map((i: object) => ({ ...i, logged_date: today, meal_slot: "breakfast" })) });
    expect(logs.status).toBe(201);
    expect(logs.body.entries[0]).toMatchObject({ name: "Oats", food_id: null });
    expect((await call("DELETE", `/meals/${meal.id}`)).status).toBe(200);
  });
});

describe("recipes", () => {
  it("can be changed, and logged in grams once the cooked weight is known", async () => {
    const call = await person("recipe");
    const food = (await call("POST", "/foods", oats)).body.food;
    const recipe = (await call("POST", "/recipes", { name: "Porridge", servings: 2, ingredients: [{ food_id: food.id, servings_count: 4 }] })).body.recipe;
    expect(recipe).toMatchObject({ calories_per_serving: 370, cooked_weight_g: null, nutrients_per_serving: { iron_mg: 4, saturated_fat_g: 1.2 } });

    const changed = (await call("PUT", `/recipes/${recipe.id}`, { name: "Big porridge", cooked_weight_g: 800 })).body.recipe;
    expect(changed).toMatchObject({ name: "Big porridge", servings: 2, cooked_weight_g: 800, calories_per_serving: 370 });
    expect(changed.ingredients).toHaveLength(1);

    // 200 of 800 g are half a serving
    const log = await call("POST", "/nutrition/logs", {
      logged_date: today, meal_slot: "breakfast", entry_type: "recipe", recipe_id: recipe.id, name: "Big porridge",
      quantity: 0.5, serving_size: 400, serving_unit: "g", calories_kcal: 185,
    });
    expect(log.body.entry.nutrients).toEqual({ iron_mg: 2, saturated_fat_g: 0.6 });
  });
});

describe("nutrients", () => {
  it("follow the amount of a food, and unknown ones stay unknown", async () => {
    const call = await person("nutrients");
    const food = (await call("POST", "/foods", oats)).body.food;
    const log = (await call("POST", "/nutrition/logs", entry(food, { logged_date: today, meal_slot: "lunch", quantity: 2 }))).body.entry;
    expect(log.nutrients).toEqual({ iron_mg: 4, saturated_fat_g: 1.2 });
    const more = (await call("PATCH", `/nutrition/logs/${log.id}`, { quantity: 3 })).body.entry;
    expect(more.nutrients).toEqual({ iron_mg: 6, saturated_fat_g: 1.8 });
    const portion = (await call("POST", `/foods/${food.id}/correct`, { serving_size: 100, serving_unit: "g", calories_kcal: 370, protein_g: 13, carbs_g: 60, fat_g: 7 })).body.food;
    expect(portion.nutrients).toEqual({ iron_mg: 4, saturated_fat_g: 1.2 });
  });

  it("nobody can read a food of someone else through a log", async () => {
    const call = await person("private");
    const other = await person("curious");
    const food = (await call("POST", "/foods", oats)).body.food;
    const log = (await other("POST", "/nutrition/logs", entry(food, { logged_date: today, meal_slot: "lunch" }))).body.entry;
    expect(log).toMatchObject({ food_id: null, nutrients: null });
  });

  it("are read from Open Food Facts, per serving only when its size is known", () => {
    const nutriments = { "energy-kcal_serving": 130, "energy-kcal_100g": 433, "saturated-fat_100g": 10, "saturated-fat_serving": 3, "calcium_100g": 0.12, "calcium_serving": 0.036, "sodium_100g": 0.004, "sodium_serving": 0.0012 };
    const bar = { code: "4000000000001", product_name: "Bar", nutriments };
    expect(parseOffProduct({ ...bar, serving_quantity: "30" })).toMatchObject({
      servingSize: 30, caloriesKcal: 130, sodiumMg: 1.2, nutrients: { saturated_fat_g: 3, calcium_mg: 36 },
    });
    expect(parseOffProduct(bar)).toMatchObject({ servingSize: 100, caloriesKcal: 433, sodiumMg: 4, nutrients: { saturated_fat_g: 10, calcium_mg: 120 } });
  });

  it("USDA values per 100 g are worked out for the serving on the package", async () => {
    const answer = { foods: [{ fdcId: 1, description: "Granola", servingSize: 30, servingSizeUnit: "GRM", foodNutrients: [{ nutrientNumber: "208", value: 400 }, { nutrientNumber: "303", value: 5 }] }] };
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify(answer)));
    const [granola] = await searchUsdaFoods("granola", "key");
    vi.unstubAllGlobals();
    expect(granola).toMatchObject({ servingSize: 30, servingUnit: "g", caloriesKcal: 120, nutrients: { iron_mg: 1.5 } });
  });
});

describe("summary", () => {
  it("leaves today out of the averages and uses each day's own goal", async () => {
    const call = await person("summary");
    const goal = (day_type: string, calories_kcal: number) => ({ day_type, calories_kcal, protein_g: 100, carbs_g: 200, fat_g: 60, fiber_g: 30, sugar_g: 50, sodium_mg: 2300, water_ml: 2000 });
    await call("PUT", "/nutrition/goals", { goals: [goal("default", 2000), goal("training", 3000), goal("rest", 2000)] });
    await call("PUT", "/auth/me", { nutrition_target_mode: "split" });
    await call("PUT", "/nutrition/day-type", { date: day(2), day_type: "training" });
    const log = (back: number, calories_kcal: number, protein_g: number) =>
      call("POST", "/nutrition/logs", { logged_date: day(back), meal_slot: "lunch", entry_type: "quick_add", name: "All", calories_kcal, protein_g });
    await log(0, 300, 5);
    await log(1, 2000, 120);
    await log(2, 3000, 60);
    const s = (await call("GET", "/nutrition/summary?days=7")).body;
    expect(s.logged_days).toBe(3);
    expect(s.averages).toMatchObject({ calories_kcal: 2500, protein_g: 90 });
    expect(s.adherence).toMatchObject({ calorie_target_pct: 100, protein_target_pct: 50 });
    expect(s.daily_trend.map((d: { target_kcal: number | null }) => d.target_kcal).slice(-3)).toEqual([3000, 2000, 2000]);
  });
});

describe("fasting", () => {
  it("runs one fast at a time and keeps sensible times", async () => {
    const call = await person("fast");
    const at = (hoursAgo: number) => new Date(Date.now() - hoursAgo * 3_600_000).toISOString();
    expect((await call("POST", "/fasting", { goal_hours: 16, started_at: at(-2) })).status).toBe(400);
    expect((await call("POST", "/fasting", { goal_hours: 48 })).status).toBe(400);
    const fast = (await call("POST", "/fasting", { goal_hours: 16, started_at: at(10) })).body.fast;
    expect((await call("POST", "/fasting", { goal_hours: 16 })).status).toBe(409);
    expect((await call("GET", "/fasting")).body.current.id).toBe(fast.id);
    expect((await call("PATCH", `/fasting/${fast.id}`, { ended_at: at(11) })).status).toBe(400);
    expect((await call("PATCH", `/fasting/${fast.id}`, { started_at: at(12), goal_hours: 14 })).body.fast.goal_hours).toBe(14);
    await call("PATCH", `/fasting/${fast.id}`, { ended_at: at(0) });
    const all = (await call("GET", "/fasting")).body;
    expect(all.current).toBeNull();
    expect(all.recent).toHaveLength(1);
    const other = await person("fast2");
    expect((await other("DELETE", `/fasting/${fast.id}`)).status).toBe(404);
    expect((await call("DELETE", `/fasting/${fast.id}`)).status).toBe(200);
  });
});
