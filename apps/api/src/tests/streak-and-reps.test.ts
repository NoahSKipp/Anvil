import { afterAll, beforeAll, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { eq } from "drizzle-orm";
import { buildApp } from "../app.js";
import { closeDb, getDb } from "../db/client.js";
import { runMigrations } from "../db/migrate.js";
import { seedDatabase } from "../db/seed.js";
import { users } from "../db/schema.js";

let app: FastifyInstance;
let userId = "";
let headers = {};
const DAY = 86_400_000;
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
    payload: { email: `streak-${Date.now()}@anvil.local`, password: "StrongPassword123!", display_name: "Streak" },
  });
  userId = reg.json().user.id;
  headers = { Authorization: `Bearer ${reg.json().token}` };
});
afterAll(async () => {
  await getDb().delete(users).where(eq(users.id, userId));
  await app.close();
  await closeDb();
});

it("returns the best weight per rep count, the streak of weeks, and a changed time", async () => {
  const [bench] = (await call("GET", "/exercises?q=bench%20press")).json().exercises;
  const past = async (daysAgo: number, sets: object[]) => {
    const end = Date.now() - daysAgo * DAY;
    const res = await call("POST", "/workouts", {
      title: "Past",
      start_time: new Date(end - 3600_000).toISOString(),
      end_time: new Date(end).toISOString(),
      duration_seconds: 3600,
      visibility: "private",
      exercises: [{ exercise_id: bench.id, sets }],
    });
    expect(res.statusCode).toBe(201);
  };
  await past(14, [{ weight_kg: 80, reps: 8 }, { weight_kg: 100, reps: 1 }, { weight_kg: 200, reps: 3, set_type: "warmup" }]);
  await past(7, [{ weight_kg: 85, reps: 8 }, { weight_kg: 85, reps: 8 }]);
  // Further back, after a gap
  await past(35, [{ weight_kg: 60, reps: 12 }]);

  const started = (await call("POST", "/workouts/active", { title: "Now" })).json().workout;
  const start = new Date(Date.now() - 90 * 60_000).toISOString();
  const done = (
    await call("POST", `/workouts/active/${started.id}/finish`, {
      start_time: start,
      end_time: new Date().toISOString(),
      duration_seconds: 5400,
      exercises: [{ exercise_id: bench.id, order_index: 0, sets: [{ weight_kg: 90, reps: 5, is_completed: true }, { weight_kg: 120, reps: 5, is_completed: false }] }],
    })
  ).json();
  expect(done.workout).toMatchObject({ start_time: start, duration_seconds: 5400 });
  expect(done.streak).toMatchObject({ weeks: 3, longest: 3, extended: true, workouts: 1 });
  expect(done.streak.days).toEqual([done.streak.today]);

  const { rep_records } = (await call("GET", `/exercises/${bench.id}`)).json();
  expect(rep_records.map((r: { reps: number; weight_kg: number }) => [r.reps, r.weight_kg])).toEqual([[1, 100], [5, 90], [8, 85], [12, 60]]);
  expect(rep_records[2].date).toBe(new Date(Date.now() - 7 * DAY).toISOString().slice(0, 10));
});
