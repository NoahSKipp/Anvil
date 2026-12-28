import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { eq, inArray } from "drizzle-orm";
import { buildApp } from "../app.js";
import { closeDb, getDb } from "../db/client.js";
import { runMigrations } from "../db/migrate.js";
import { seedDatabase } from "../db/seed.js";
import { healthConnectDaily, users, workouts } from "../db/schema.js";

let app: FastifyInstance;
const stamp = Date.now();
const password = "StrongPassword123!";
const ids: string[] = [];
const tokens: string[] = [];

async function register(name: string) {
  const res = await app.inject({
    method: "POST",
    url: "/api/v1/auth/register",
    payload: { email: `${name}-${stamp}@anvil.local`, password, display_name: `Mod ${name}` },
  });
  expect(res.statusCode).toBe(201);
  ids.push(res.json().user.id);
  tokens.push(res.json().token);
}
const h = (i: number) => ({ Authorization: `Bearer ${tokens[i]}` });

beforeAll(async () => {
  await runMigrations();
  await seedDatabase();
  app = await buildApp({ logger: false });
  await app.ready();
  await register("alpha");
  await register("bravo");
});

afterAll(async () => {
  await getDb().delete(users).where(inArray(users.id, ids));
  await app.close();
  await closeDb();
});

describe("blocking and reporting", () => {
  it("blocking severs friendship and hides both sides from each other", async () => {
    const req = await app.inject({
      method: "POST",
      url: "/api/v1/social/friends/request",
      headers: h(0),
      payload: { user_id: ids[1] },
    });
    expect(req.statusCode).toBe(201);

    const block = await app.inject({
      method: "POST",
      url: `/api/v1/social/blocks/${ids[1]}`,
      headers: h(0),
    });
    expect(block.statusCode).toBe(200);

    // Neither side can open the other's profile.
    for (const [viewer, target] of [[0, 1], [1, 0]]) {
      const profile = await app.inject({
        method: "GET",
        url: `/api/v1/social/profile/${ids[target]}`,
        headers: h(viewer),
      });
      expect(profile.statusCode).toBe(404);
    }

    // Friend requests are refused both ways.
    const again = await app.inject({
      method: "POST",
      url: "/api/v1/social/friends/request",
      headers: h(1),
      payload: { user_id: ids[0] },
    });
    expect(again.statusCode).toBe(403);

    const list = await app.inject({ method: "GET", url: "/api/v1/social/blocks", headers: h(0) });
    expect(list.json().users.map((u: { id: string }) => u.id)).toEqual([ids[1]]);

    const unblock = await app.inject({
      method: "DELETE",
      url: `/api/v1/social/blocks/${ids[1]}`,
      headers: h(0),
    });
    expect(unblock.statusCode).toBe(200);
    const profile = await app.inject({
      method: "GET",
      url: `/api/v1/social/profile/${ids[1]}`,
      headers: h(0),
    });
    expect(profile.statusCode).toBe(200);
  });

  it("rejects self-block and self-report", async () => {
    const self = await app.inject({
      method: "POST",
      url: `/api/v1/social/blocks/${ids[0]}`,
      headers: h(0),
    });
    expect(self.statusCode).toBe(400);
    const selfReport = await app.inject({
      method: "POST",
      url: "/api/v1/social/reports",
      headers: h(0),
      payload: { target_type: "user", target_id: ids[0], reason: "spam" },
    });
    expect(selfReport.statusCode).toBe(400);
  });

  it("stores reports, and only admins can read them", async () => {
    const ok = await app.inject({
      method: "POST",
      url: "/api/v1/social/reports",
      headers: h(0),
      payload: { target_type: "user", target_id: ids[1], reason: "harassment", details: "test" },
    });
    expect(ok.statusCode).toBe(201);
    const list = await app.inject({ method: "GET", url: "/api/v1/social/reports", headers: h(1) });
    expect(list.statusCode).toBe(403);
  });
});

describe("app mode and onboarding", () => {
  it("new users start un-onboarded in full mode and can change mode", async () => {
    const me = await app.inject({ method: "GET", url: "/api/v1/auth/me", headers: h(0) });
    expect(me.json().user.app_mode).toBe("full");
    expect(me.json().user.onboarding_done).toBe(false);

    const patch = await app.inject({
      method: "PATCH",
      url: "/api/v1/auth/me",
      headers: h(0),
      payload: { app_mode: "nutrition", onboarding_done: true },
    });
    expect(patch.statusCode).toBe(200);
    expect(patch.json().user.app_mode).toBe("nutrition");
    expect(patch.json().user.onboarding_done).toBe(true);

    const bad = await app.inject({
      method: "PATCH",
      url: "/api/v1/auth/me",
      headers: h(0),
      payload: { app_mode: "nope" },
    });
    expect(bad.statusCode).toBe(400);
  });
});

describe("burned calories opt-in", () => {
  it("leaves the goal alone without the calculator details", async () => {
    const date = "2026-01-15";
    await getDb()
      .insert(healthConnectDaily)
      .values({ userId: ids[1], recordedDate: date, activeCaloriesKcal: 450.4 });

    const get = async () =>
      (
        await app.inject({
          method: "GET",
          url: `/api/v1/nutrition/logs?from=${date}`,
          headers: h(1),
        })
      ).json().days[0];

    const off = await get();
    expect(off.burned_calories_kcal).toBe(0);
    expect(off.active_calories_kcal).toBe(450);

    await app.inject({
      method: "PATCH",
      url: "/api/v1/auth/me",
      headers: h(1),
      payload: { add_burned_calories: true },
    });
    const on = await get();
    expect(on).toMatchObject({ burned_calories_kcal: 0, active_calories_kcal: 450, goal_follows_burn: "needs_profile" });
    expect(on.target.calories_kcal).toBe(off.target.calories_kcal);
  });

  it("estimates from the total, or falls back to workouts", async () => {
    const date = "2026-01-16";
    const at = new Date(`${date}T12:00:00Z`);
    await getDb().insert(healthConnectDaily).values({ userId: ids[1], recordedDate: date, activeCaloriesKcal: 0, totalCaloriesKcal: 2100 });
    await getDb()
      .insert(workouts)
      .values({ userId: ids[1], title: "Run", status: "completed", startTime: at, endTime: at, timeZone: "UTC", activeCaloriesKcal: 180 });
    const get = async (d: string) =>
      (await app.inject({ method: "GET", url: `/api/v1/nutrition/logs?from=${d}`, headers: h(1) })).json().days[0];
    expect(await get(date)).toMatchObject({ active_calories_kcal: 0, burned_calories_kcal: 0, workout_burned_kcal: 180, total_burned_kcal: 2100, health_synced: true });

    // With height, age and weight known, what the body burns at rest comes off the total
    const profile = { sex: "male" as const, age: 30, height_cm: 180, weight_kg: 80, activity_level: "light" as const, goal: "maintenance" as const, rate: "mild" as const, protein_g_per_kg: 2, fat_pct: 25, training_day_kcal_delta: 0 };
    const setProfile = (nutritionProfile: typeof profile | null) => getDb().update(users).set({ nutritionProfile }).where(eq(users.id, ids[1]));
    await setProfile(profile); // 1780 kcal a day at rest, 2448 with light activity
    const goal = (await get(date)).target.calories_kcal;
    expect(await get(date)).toMatchObject({ active_calories_kcal: 320, active_estimated: true, burned_calories_kcal: 0, goal_follows_burn: "on" });
    // Synced at noon: only half a day at rest
    await getDb().update(healthConnectDaily).set({ syncedAt: at }).where(eq(healthConnectDaily.recordedDate, date));
    const noon = await get(date);
    expect(noon.active_calories_kcal).toBe(1210);
    // 2100 by noon and 890 more at rest is 540 above the 2448
    expect(noon.burned_calories_kcal).toBe(540);
    expect(noon.target.calories_kcal).toBe(goal + 540);

    // Synced only days later, with a few active calories from one workout: the total still counts
    const sync = (day: object) => app.inject({ method: "POST", url: "/api/v1/health-connect/sync", headers: h(1), payload: { days: [{ date, ...day }] } });
    await sync({ total_calories_kcal: 2700, active_calories_kcal: 60 });
    expect(await get(date)).toMatchObject({ active_calories_kcal: 920, active_estimated: true });
    // A phone without data for that day wipes nothing
    await sync({ steps: 0 });
    expect(await get(date)).toMatchObject({ active_calories_kcal: 920, total_burned_kcal: 2700 });
    // Active calories that fit the total are taken as they are
    await sync({ total_calories_kcal: 2700, active_calories_kcal: 800 });
    expect(await get(date)).toMatchObject({ active_calories_kcal: 800, active_estimated: false });

    // Quiet day: the goal only goes down when asked to, and not below 1500
    await sync({ total_calories_kcal: 2100, active_calories_kcal: 320 });
    expect((await get(date)).target.calories_kcal).toBe(goal);
    const me = await app.inject({ method: "PATCH", url: "/api/v1/auth/me", headers: h(1), payload: { lower_goal_on_quiet_days: true } });
    expect(me.json().user.lower_goal_on_quiet_days).toBe(true);
    const quiet = await get(date);
    expect(quiet.burned_calories_kcal).toBe(-350);
    expect(quiet.target.calories_kcal).toBe(goal - 350);
    await setProfile(null);

    expect(await get("2026-01-17")).toMatchObject({ workout_burned_kcal: 0, total_burned_kcal: 0, health_synced: false });
  });
});

describe("community foods, region and progress photos", () => {
  const code = String(Math.floor(10_000_000_000 + Math.random() * 80_000_000_000));
  const tinyJpeg = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/yQALCAABAAEBAREA/8wABgAQEAX/2gAIAQEAAD8A0s8g/9k=";

  it("lets one user add a missing barcode that another user can find", async () => {
    const add = await app.inject({
      method: "POST",
      url: "/api/v1/foods/community",
      headers: h(0),
      payload: {
        name: "Test Müsli",
        brand: "Testmarke",
        barcode: code,
        serving_size: 50,
        serving_unit: "g",
        calories_kcal: 190,
        protein_g: 5,
        carbs_g: 30,
        fat_g: 4,
        image_url: tinyJpeg,
      },
    });
    expect(add.statusCode).toBe(201);
    expect(add.json().food.source).toBe("community");

    const lookup = await app.inject({
      method: "GET",
      url: `/api/v1/foods/barcode/${code}`,
      headers: h(1),
    });
    expect(lookup.statusCode).toBe(200);
    expect(lookup.json().food.name).toBe("Test Müsli");

    const dup = await app.inject({
      method: "POST",
      url: "/api/v1/foods/community",
      headers: h(1),
      payload: { name: "Other", barcode: code },
    });
    expect(dup.statusCode).toBe(409);

    const bad = await app.inject({
      method: "POST",
      url: "/api/v1/foods/community",
      headers: h(1),
      payload: { name: "x", barcode: "abc" },
    });
    expect(bad.statusCode).toBe(400);
  });

  it("stores a food region and rejects unknown ones", async () => {
    const ok = await app.inject({
      method: "PATCH",
      url: "/api/v1/auth/me",
      headers: h(1),
      payload: { food_region: "de" },
    });
    expect(ok.json().user.food_region).toBe("de");
    const bad = await app.inject({
      method: "PATCH",
      url: "/api/v1/auth/me",
      headers: h(1),
      payload: { food_region: "zz" },
    });
    expect(bad.statusCode).toBe(400);
  });

  it("saves, lists and deletes progress photos per user", async () => {
    const add = await app.inject({
      method: "POST",
      url: "/api/v1/progress-photos",
      headers: h(0),
      payload: { image: tinyJpeg, taken_date: "2026-02-01", pose: "front", weight_kg: 80 },
    });
    expect(add.statusCode).toBe(201);
    const id = add.json().photo.id;

    const mine = await app.inject({ method: "GET", url: "/api/v1/progress-photos", headers: h(0) });
    expect(mine.json().photos).toHaveLength(1);
    const theirs = await app.inject({ method: "GET", url: "/api/v1/progress-photos", headers: h(1) });
    expect(theirs.json().photos).toHaveLength(0);

    const forbidden = await app.inject({
      method: "DELETE",
      url: `/api/v1/progress-photos/${id}`,
      headers: h(1),
    });
    expect(forbidden.statusCode).toBe(404);
    const del = await app.inject({
      method: "DELETE",
      url: `/api/v1/progress-photos/${id}`,
      headers: h(0),
    });
    expect(del.statusCode).toBe(200);
  });
});
