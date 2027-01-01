import { afterAll, beforeAll, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { eq, inArray } from "drizzle-orm";
import { addDaysIsoDate, todayIsoDate } from "@anvil/shared";
import { buildApp } from "../app.js";
import { closeDb, getDb } from "../db/client.js";
import { runMigrations } from "../db/migrate.js";
import { exercises, routineExercises, routines, users } from "../db/schema.js";

type Person = { id: string; auth: Record<string, string> };
type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
let app: FastifyInstance;
let owner: Person;
let friend: Person;
const call = (method: Method, url: string, who: Person | null, payload?: object) =>
  app.inject({ method, url: `/api/v1${url}`, headers: who?.auth ?? {}, ...(payload ? { payload } : {}) });

beforeAll(async () => {
  await runMigrations();
  app = await buildApp({ logger: false });
  const register = async (name: string): Promise<Person> => {
    const r = await app.inject({
      method: "POST",
      url: "/api/v1/auth/register",
      payload: { email: `link-${name}-${Date.now()}@anvil.local`, password: "StrongPassword123!", display_name: name },
    });
    return { id: r.json().user.id, auth: { Authorization: `Bearer ${r.json().token}` } };
  };
  owner = await register("Owner");
  friend = await register("Friend");
});
afterAll(async () => {
  await getDb().delete(routines).where(inArray(routines.userId, [owner.id, friend.id]));
  await getDb().delete(users).where(inArray(users.id, [owner.id, friend.id]));
  await app.close();
  await closeDb();
});

it("shares a routine without weights, and lets others copy it with its custom exercise", async () => {
  const own = (await call("POST", "/exercises", owner, { name: "Sled March", primary_muscle: "quads", secondary_muscles: [], equipment: "other", tracking_type: "weight_reps" })).json().exercise;
  const made = await call("POST", "/routines", owner, {
    name: "Leg Day",
    exercises: [
      { exercise_id: own.id, rest_seconds: 60, notes: "Stay low", sets: [{ set_index: 0, target_weight_kg: 123, target_reps: 8 }] },
      { exercise_slug: "push-up", sets: [{ set_index: 0, target_reps_min: 8, target_reps_max: 12 }] },
    ],
  });
  const id = made.json().routine.id;
  const link = `/routines/${id}/link`;
  expect((await call("GET", link, owner)).json()).toEqual({ token: null });
  expect((await call("POST", link, friend)).statusCode).toBe(404);
  const token = (await call("POST", link, owner)).json().token;
  expect(token).toMatch(/^[\w-]{24}$/);
  expect((await call("POST", link, owner)).json().token).toBe(token);

  // Signed out
  const seen = await call("GET", `/shared-routines/${token}`, null);
  expect(seen.statusCode).toBe(200);
  expect(seen.json().routine).toMatchObject({ name: "Leg Day", shared_by: "Owner", exercises: [{ exercise_name: "Sled March", notes: "Stay low" }, { exercise_slug: "push-up" }] });
  expect(seen.body).not.toContain("weight_kg");
  expect(seen.body).not.toContain("123");
  expect(seen.body).not.toContain(owner.id);
  expect((await call("POST", `/shared-routines/${token}/add`, null)).statusCode).toBe(401);

  const first = (await call("POST", `/shared-routines/${token}/add`, friend)).json().routine;
  const again = (await call("POST", `/shared-routines/${token}/add`, friend)).json().routine;
  expect(first.exercises.map((e: { sets: Array<{ target_weight_kg: null }> }) => e.sets[0].target_weight_kg)).toEqual([null, null]);
  expect(first.exercises[0].exercise_id).not.toBe(own.id);
  expect(again.exercises[0].exercise_id).toBe(first.exercises[0].exercise_id);
  expect(await getDb().select().from(exercises).where(eq(exercises.userId, friend.id))).toHaveLength(1);
  expect((await call("GET", "/routines", friend)).json().routines).toHaveLength(2);

  expect((await call("DELETE", link, owner)).json()).toEqual({ token: null });
  expect((await call("GET", `/shared-routines/${token}`, null)).statusCode).toBe(404);
  expect((await call("POST", `/shared-routines/${token}/add`, friend)).statusCode).toBe(404);
  // Shared again gets a new link, and deleting the routine ends it
  const next = (await call("POST", link, owner)).json().token;
  expect(next).not.toBe(token);
  await call("DELETE", `/routines/${id}`, owner);
  expect((await call("GET", `/shared-routines/${next}`, null)).statusCode).toBe(404);
});

it("leaves copies working when the author of a custom exercise goes", async () => {
  const r = await app.inject({ method: "POST", url: "/api/v1/auth/register", payload: { email: `link-gone-${Date.now()}@anvil.local`, password: "StrongPassword123!", display_name: "Gone" } });
  const gone = { id: r.json().user.id, auth: { Authorization: `Bearer ${r.json().token}` } };
  const ex = (await call("POST", "/exercises", gone, { name: "Rope Row", primary_muscle: "lats", secondary_muscles: [], equipment: "other", tracking_type: "weight_reps" })).json().exercise;
  const mine = (await call("POST", "/routines", friend, { name: "Old copy", exercises: [{ exercise_slug: "push-up", sets: [{ target_reps: 8 }] }] })).json().routine;
  await getDb().update(routineExercises).set({ exerciseId: ex.id }).where(eq(routineExercises.routineId, mine.id));
  expect((await call("DELETE", "/auth/me", gone, { confirm: "DELETE", password: "StrongPassword123!" })).statusCode).toBe(200);
  const after = (await call("GET", `/routines/${mine.id}`, friend)).json().routine;
  expect(after.exercises[0].exercise_name).toBe("Rope Row");
  expect(after.exercises[0].exercise_id).not.toBe(ex.id);
});

it("lists training days and keeps a plan over several weeks", async () => {
  const today = todayIsoDate();
  const at = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
  for (const n of [1, 1, 3, 9]) {
    await call("POST", "/workouts", owner, { title: "W", start_time: at(n), end_time: at(n), duration_seconds: 600, exercises: [{ exercise_slug: "push-up", sets: [{ reps: 10 }] }] });
  }
  const from = addDaysIsoDate(today, -5);
  expect((await call("GET", `/workouts/days?from=${from}`, owner)).json().days).toEqual([addDaysIsoDate(today, -3), addDaysIsoDate(today, -1)]);
  expect((await call("GET", `/workouts/days?from=${from}`, friend)).json().days).toEqual([]);

  const rotation = { slots: [{ routine_id: null }], anchor_date: today, anchor_index: 0, reset: { enabled: false, type: "weekly", weekday: 0, idle_days: 7 } };
  const block = { weeks: 6, per_week: 3, start_date: today, start_week: 2 };
  expect((await call("PATCH", "/auth/me", owner, { routine_rotation: { ...rotation, block } })).statusCode).toBe(200);
  expect((await call("GET", "/auth/me", owner)).json().user.routine_rotation.block).toEqual(block);
  expect((await call("PATCH", "/auth/me", owner, { routine_rotation: { ...rotation, block: { ...block, weeks: 5 } } })).statusCode).toBe(400);
  expect((await call("PATCH", "/auth/me", owner, { routine_rotation: rotation })).statusCode).toBe(200);
});
