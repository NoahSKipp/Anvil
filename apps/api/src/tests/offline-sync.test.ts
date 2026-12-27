import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, inArray } from "drizzle-orm";
import { buildApp } from "../app.js";
import { closeDb, getDb } from "../db/client.js";
import { exercises, users } from "../db/schema.js";

type App = Awaited<ReturnType<typeof buildApp>>;
let app: App;
const ids: string[] = [];
const tokens: string[] = [];

const call = async (who: number, method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", url: string, payload?: object) => {
  const res = await app.inject({ method, url: `/api/v1${url}`, headers: { authorization: `Bearer ${tokens[who]}` }, payload });
  return { status: res.statusCode, body: res.json() };
};
const day = async (who: number, date: string) => (await call(who, "GET", `/nutrition/logs?from=${date}&to=${date}`)).body.days[0];

beforeAll(async () => {
  app = await buildApp();
  await app.ready();
  for (const n of ["a", "b"]) {
    const res = await app.inject({
      method: "POST",
      url: "/api/v1/auth/register",
      payload: { email: `offline-${n}-${randomUUID()}@anvil.local`, password: "Sup3r-secret-pw", display_name: `Offline ${n}` },
    });
    const body = res.json();
    ids.push(body.user.id);
    tokens.push(body.token);
  }
});

afterAll(async () => {
  await getDb().delete(users).where(inArray(users.id, ids));
  await app.close();
  await closeDb();
});

const date = "2026-03-10";
const meal = (id: string, extra: object = {}) => ({
  id,
  logged_date: date,
  logged_at: "2026-03-10T12:30:00.000Z",
  meal_slot: "lunch",
  name: "Rice",
  calories_kcal: 300,
  ...extra,
});

describe("entries sent again after a lost connection", () => {
  it("saves food once, also when only a part of it arrived before", async () => {
    const [one, two] = [randomUUID(), randomUUID()];
    const first = await call(0, "POST", "/nutrition/logs", meal(one));
    expect(first.status).toBe(201);
    expect(first.body.entry).toMatchObject({ id: one, logged_at: "2026-03-10T12:30:00.000Z" });

    const again = await call(0, "POST", "/nutrition/logs", { entries: [meal(one), meal(two, { name: "Beans" })] });
    expect(again.status).toBe(201);
    expect(again.body.entries.map((e: { id: string }) => e.id).sort()).toEqual([one, two].sort());
    expect((await day(0, date)).totals.calories_kcal).toBe(600);
  });

  it("saves water and body weight once", async () => {
    const water = { id: randomUUID(), logged_date: date, amount_ml: 250, logged_at: "2026-03-10T08:00:00.000Z" };
    const weight = { id: randomUUID(), recorded_date: date, weight_kg: 80 };
    for (let i = 0; i < 2; i++) {
      expect((await call(0, "POST", "/nutrition/water", water)).body.log).toMatchObject({ id: water.id, logged_at: water.logged_at });
      expect((await call(0, "POST", "/metrics/body", weight)).body.metric.id).toBe(weight.id);
    }
    expect((await day(0, date)).water_logs).toHaveLength(1);
    expect((await call(0, "GET", "/metrics/body")).body.count).toBe(1);
  });

  it("never touches or shows an entry of someone else", async () => {
    const [food, water, weight] = [randomUUID(), randomUUID(), randomUUID()];
    await call(0, "POST", "/nutrition/logs", meal(food, { name: "Secret" }));
    await call(0, "POST", "/nutrition/water", { id: water, logged_date: date, amount_ml: 100 });
    await call(0, "POST", "/metrics/body", { id: weight, recorded_date: date, weight_kg: 81 });
    const tries = [
      await call(1, "POST", "/nutrition/logs", meal(food)),
      await call(1, "POST", "/nutrition/water", { id: water, logged_date: date, amount_ml: 999 }),
      await call(1, "POST", "/metrics/body", { id: weight, recorded_date: date, weight_kg: 99 }),
    ];
    for (const t of tries) {
      expect(t.status).toBe(409);
      expect(JSON.stringify(t.body)).not.toContain("Secret");
    }
    expect((await day(0, date)).water_logs.find((w: { id: string }) => w.id === water).amount_ml).toBe(100);
  });
});

describe("workouts without a connection", () => {
  const sets = async () => {
    const [ex] = await getDb().select({ id: exercises.id }).from(exercises).where(eq(exercises.trackingType, "weight_reps")).limit(1);
    return [{ exercise_id: ex.id, sets: [{ weight_kg: 100, reps: 5, is_completed: true }] }];
  };

  it("takes a workout that was started and finished offline, once", async () => {
    const id = randomUUID();
    const body = {
      title: "Garage",
      exercises: await sets(),
      started_offline: { start_time: "2026-03-10T17:00:00.000Z", routine_id: randomUUID() },
      end_time: "2026-03-10T18:00:00.000Z",
      duration_seconds: 3600,
    };
    const done = await call(0, "POST", `/workouts/active/${id}/finish`, body);
    expect(done.status).toBe(200);
    expect(done.body.workout).toMatchObject({
      id,
      title: "Garage",
      status: "completed",
      routine_id: null,
      start_time: "2026-03-10T17:00:00.000Z",
      end_time: "2026-03-10T18:00:00.000Z",
      total_volume_kg: 500,
    });
    const again = await call(0, "POST", `/workouts/active/${id}/finish`, body);
    expect(again.status).toBe(200);
    expect(again.body.workout.id).toBe(id);
    expect((await call(0, "GET", "/workouts?limit=50")).body.workouts).toHaveLength(1);

    expect((await call(1, "POST", `/workouts/active/${id}/finish`, body)).status).toBe(404);
    expect((await call(1, "POST", "/workouts/active", { id })).status).toBe(409);
  });

  it("keeps the id and start of a workout that is still open, next to one from another device", async () => {
    const id = randomUUID();
    const start = { id, title: "Late", start_time: "2026-03-11T06:00:00.000Z" };
    const opened = await call(0, "POST", "/workouts/active", start);
    expect(opened.body).toMatchObject({ resumed: false, workout: { id, start_time: start.start_time } });
    expect((await call(0, "POST", "/workouts/active", start)).body.resumed).toBe(false);

    const other = randomUUID();
    expect((await call(0, "POST", "/workouts/active", { id: other })).body).toMatchObject({ resumed: true, workout: { id } });
    const done = await call(0, "POST", `/workouts/active/${other}/finish`, {
      exercises: await sets(),
      started_offline: { start_time: "2026-03-11T07:00:00.000Z" },
      end_time: "2026-03-11T08:00:00.000Z",
    });
    expect(done.status).toBe(200);
    expect((await call(0, "GET", "/workouts/active")).body.workout.id).toBe(id);
  });

  it("does not finish an unknown workout by itself", async () => {
    expect((await call(0, "POST", `/workouts/active/${randomUUID()}/finish`, { title: "x" })).status).toBe(404);
  });
});
