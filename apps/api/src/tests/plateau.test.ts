import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { eq } from "drizzle-orm";
import { buildApp } from "../app.js";
import { closeDb, getDb } from "../db/client.js";
import { runMigrations } from "../db/migrate.js";
import { seedDatabase } from "../db/seed.js";
import { bodyMetrics, healthConnectDaily, nutritionLogs, trainingBreaks, users } from "../db/schema.js";
import { strengthTrend } from "../services/plateau.js";

const DAY = 86_400_000;
const NOW = Date.now();
const run = (values: number[], every = 5, endedDaysAgo = 1) =>
  values.map((e1rm, i) => ({ e1rm, at: NOW - (endedDaysAgo + (values.length - 1 - i) * every) * DAY }));

describe("telling a plateau from chance", () => {
  const flat = [100, 98, 101, 99, 100, 97, 100.5, 99, 100, 98.5, 100];
  it("sees a lift that stands still", () => {
    expect(strengthTrend(run(flat), NOW)).toMatchObject({ status: "flat", weeks: 7, sessions: 10, best_kg: 100 });
  });
  it("leaves progress alone, also slow progress and progress behind one lucky day", () => {
    expect(strengthTrend(run(flat.map((_, i) => 100 + i)), NOW)).toBeNull();
    expect(strengthTrend(run(flat.map((_, i) => 100 + i * 0.3)), NOW)).toBeNull();
    expect(strengthTrend(run([112, ...flat.map((_, i) => 98 + i * 0.6)]), NOW)).toBeNull();
  });
  it("waits for six weeks and six sessions", () => {
    expect(strengthTrend(run(flat.slice(0, 8)), NOW)).toBeNull();
    expect(strengthTrend(run([100, 99, 100, 99, 100], 12), NOW)).toBeNull();
    expect(strengthTrend([], NOW)).toBeNull();
  });
  it("starts again after a pause, and says nothing about lifts no longer trained", () => {
    const back = [...run([120, 121], 5, 80), ...run([100, 101, 102], 5)];
    expect(strengthTrend(back, NOW)).toBeNull();
    expect(strengthTrend(run(flat, 5, 25), NOW)).toBeNull();
  });
  it("sees a lift that goes down", () => {
    expect(strengthTrend(run(flat.map((_, i) => 110 - i)), NOW)).toMatchObject({ status: "declining" });
  });
});

describe("GET /analytics/plateaus", () => {
  let app: FastifyInstance;
  let userId = "";
  let headers = {};
  const call = (method: "GET" | "POST", url: string, payload?: object) =>
    app.inject({ method, url: `/api/v1${url}`, headers, ...(payload ? { payload } : {}) });
  beforeAll(async () => {
    await runMigrations();
    await seedDatabase();
    app = await buildApp({ logger: false });
    await app.ready();
    const reg = await app.inject({
      method: "POST",
      url: "/api/v1/auth/register",
      payload: { email: `plateau-${NOW}@anvil.local`, password: "StrongPassword123!", display_name: "Flat" },
    });
    userId = reg.json().user.id;
    headers = { Authorization: `Bearer ${reg.json().token}` };
  });
  afterAll(async () => {
    await getDb().delete(users).where(eq(users.id, userId));
    await app.close();
    await closeDb();
  });

  it("names the lift and what stands out, and nothing without enough data", async () => {
    const list = (await call("GET", "/exercises?q=barbell%20bench%20press")).json().exercises;
    const bench = list.find((e: { equipment: string }) => e.equipment === "barbell");
    for (let week = 9; week >= 0; week--) {
      const start = NOW - (week * 7 + 1) * DAY;
      const sets = [0, 1, 2].map((i) => ({ weight_kg: 80, reps: 10, rpe: 10, is_completed: true, completed_at: new Date(start + (i + 1) * 80_000).toISOString() }));
      const res = await call("POST", "/workouts", {
        title: "Push", start_time: new Date(start).toISOString(), end_time: new Date(start + 3600_000).toISOString(),
        duration_seconds: 3600, visibility: "private", exercises: [{ exercise_id: bench.id, sets }],
      });
      expect(res.statusCode).toBe(201);
    }
    const get = async () => (await call("GET", "/analytics/plateaus")).json().plateaus;
    const signs = (p: { signs: Array<{ id: string; value: number }> }) => Object.fromEntries(p.signs.map((s) => [s.id, s.value]));

    const [first, ...others] = await get();
    expect(others).toEqual([]);
    expect(first).toMatchObject({ exercise_id: bench.id, status: "flat", weeks: 9, sessions: 9 });
    expect(signs(first)).toMatchObject({ frequency: 1, sets: 3, load: 10, hard: 10 });
    expect(Object.keys(signs(first))).not.toContain("sleep");

    const day = (n: number) => new Date(NOW - n * DAY).toISOString().slice(0, 10);
    const db = getDb();
    await db.insert(healthConnectDaily).values(Array.from({ length: 12 }, (_, i) => ({ userId, recordedDate: day(i + 1), sleepMinutes: 330 })));
    await db.insert(bodyMetrics).values([40, 30, 10, 2].map((d, i) => ({ userId, recordedDate: day(d), weightKg: [82, 82, 80, 80][i] })));
    await db.insert(nutritionLogs).values(
      Array.from({ length: 12 }, (_, i) =>
        (["breakfast", "dinner"] as const).map((mealSlot) => ({ userId, loggedDate: day(i + 1), mealSlot, name: "Food", caloriesKcal: 900, proteinG: 40 }))
      ).flat()
    );
    expect(signs((await get())[0])).toMatchObject({ sleep: 330, protein: 1, weight_loss: 2.4 });

    await db.insert(trainingBreaks).values({ userId, startDate: day(1) });
    expect(await get()).toEqual([]);
  });
});
