import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { eq } from "drizzle-orm";
import { buildApp } from "../app.js";
import { closeDb, getDb } from "../db/client.js";
import { runMigrations } from "../db/migrate.js";
import { seedDatabase } from "../db/seed.js";
import { foods, recipes, users } from "../db/schema.js";

let app: FastifyInstance;
const userIds: string[] = [];
let sharedId = "";
const barcode = "4099200123456";

beforeAll(async () => {
  await runMigrations();
  await seedDatabase();
  app = await buildApp({ logger: false });
  await app.ready();
  const [row] = await getDb()
    .insert(foods)
    .values({ source: "openfoodfacts", name: "Test Bar", barcode, servingSize: 300, servingUnit: "g", caloriesKcal: 1200 })
    .returning();
  sharedId = row.id;
});
afterAll(async () => {
  const db = getDb();
  await db.delete(foods).where(eq(foods.barcode, barcode));
  for (const id of userIds) await db.delete(users).where(eq(users.id, id));
  await app.close();
  await closeDb();
});

async function reg(tag: string) {
  const r = await app.inject({
    method: "POST",
    url: "/api/v1/auth/register",
    payload: { email: `fc-${tag}-${Date.now()}@anvil.local`, password: "StrongPassword123!", display_name: tag },
  });
  userIds.push(r.json().user.id);
  return { Authorization: `Bearer ${r.json().token}` };
}

describe("food correction", () => {
  it("saves a personal corrected copy that wins by barcode, leaving the shared row alone", async () => {
    const a = await reg("a");
    const b = await reg("b");
    await app.inject({ method: "PUT", url: `/api/v1/foods/${sharedId}`, headers: a, payload: { is_favorite: true } });
    const body = { serving_size: 30, serving_unit: "g", calories_kcal: 120, protein_g: 2, carbs_g: 20, fat_g: 3 };
    const res = await app.inject({ method: "POST", url: `/api/v1/foods/${sharedId}/correct`, headers: a, payload: body });
    expect(res.statusCode).toBe(201);
    expect(res.json().copied).toBe(true);
    expect(res.json().food).toMatchObject({ serving_size: 30, is_favorite: true });

    const mine = await app.inject({ method: "GET", url: `/api/v1/foods/barcode/${barcode}`, headers: a });
    expect(mine.json().food.serving_size).toBe(30);
    const other = await app.inject({ method: "GET", url: `/api/v1/foods/barcode/${barcode}`, headers: b });
    expect(other.json().food.serving_size).toBe(300);

    // Correcting again updates the same copy
    const again = await app.inject({ method: "POST", url: `/api/v1/foods/${sharedId}/correct`, headers: a, payload: { ...body, serving_size: 40 } });
    expect(again.json().food.id).toBe(res.json().food.id);
    expect(again.json().food.serving_size).toBe(40);
  });

  it("takes fibre, sugar and salt along to a new portion, and leaves recipes as they were", async () => {
    const a = await reg("portion");
    const call = (method: "GET" | "POST", url: string, payload?: object) =>
      app.inject({ method, url: `/api/v1${url}`, headers: a, ...(payload ? { payload } : {}) });
    const label = { name: "Beer", serving_size: 100, serving_unit: "ml", calories_kcal: 44, protein_g: 0.4, carbs_g: 3.3, fat_g: 0, fiber_g: 0.1, sugar_g: 0.2, sodium_mg: 4 };
    const beer = (await call("POST", "/foods", label)).json().food;
    const recipe = (await call("POST", "/recipes", { name: "Stew", servings: 1, ingredients: [{ food_id: beer.id, servings_count: 2 }] })).json().recipe;

    const res = await call("POST", `/foods/${beer.id}/correct`, { serving_size: 500, serving_unit: "ml", calories_kcal: 220, protein_g: 2, carbs_g: 16.5, fat_g: 0 });
    expect(res.json().food).toMatchObject({ id: beer.id, serving_size: 500, calories_kcal: 220, fiber_g: 0.5, sugar_g: 1, sodium_mg: 20 });

    const after = (await call("GET", "/recipes")).json().recipes.find((r: { id: string }) => r.id === recipe.id);
    expect(after.ingredients[0]).toMatchObject({ servings_count: 0.4, calories_kcal: 88 });

    await getDb().delete(recipes).where(eq(recipes.id, recipe.id));

    // Another unit says nothing about the amount
    const slices = await call("POST", `/foods/${beer.id}/correct`, { serving_size: 1, serving_unit: "bottle", calories_kcal: 220, protein_g: 2, carbs_g: 16.5, fat_g: 0 });
    expect(slices.json().food.fiber_g).toBe(0.5);
  });

  it("changes only what it is asked to change", async () => {
    const a = await reg("star");
    const call = (method: "POST" | "PUT", url: string, payload: object) => app.inject({ method, url: `/api/v1${url}`, headers: a, payload });
    const own = (await call("POST", "/foods", { name: "Skyr", serving_size: 150, calories_kcal: 95, protein_g: 16 })).json().food;
    const starred = (await call("PUT", `/foods/${own.id}`, { is_favorite: true })).json().food;
    expect(starred).toMatchObject({ is_favorite: true, serving_size: 150, calories_kcal: 95, protein_g: 16 });

    const press = (await call("POST", "/exercises", { name: "My press", primary_muscle: "chest", secondary_muscles: ["triceps"], equipment: "machine", tracking_type: "duration" })).json().exercise;
    const renamed = (await call("PUT", `/exercises/${press.id}`, { name: "Our press" })).json().exercise;
    expect(renamed).toMatchObject({ name: "Our press", secondary_muscles: ["triceps"], tracking_type: "duration" });
  });

  it("lists foods before anything is typed, own ones first", async () => {
    const a = await reg("empty");
    const own = await app.inject({ method: "POST", url: "/api/v1/foods", headers: a, payload: { name: "My very own and rather long porridge" } });
    const res = await app.inject({ method: "GET", url: "/api/v1/foods/search?q=&source=all&remote=false", headers: a });
    expect(res.statusCode).toBe(200);
    expect(res.json().foods[0].id).toBe(own.json().food.id);
  });
});
