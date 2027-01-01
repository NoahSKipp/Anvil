import { afterAll, beforeAll, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { inArray } from "drizzle-orm";
import { buildApp } from "../app.js";
import { closeDb, getDb } from "../db/client.js";
import { runMigrations } from "../db/migrate.js";
import { seedDatabase } from "../db/seed.js";
import { users } from "../db/schema.js";

let app: FastifyInstance;
interface Person { id: string; token: string }
const made: Person[] = [];
const call = (who: Person, method: "GET" | "POST", url: string, payload?: object) =>
  app.inject({ method, url: `/api/v1${url}`, headers: { Authorization: `Bearer ${who.token}` }, ...(payload ? { payload } : {}) });
const join = async (name: string) => {
  const res = await app.inject({
    method: "POST",
    url: "/api/v1/auth/register",
    payload: { email: `board-${name}-${Date.now()}@anvil.local`, password: "StrongPassword123!", display_name: name },
  });
  const person = { id: res.json().user.id, token: res.json().token };
  made.push(person);
  return person;
};

beforeAll(async () => {
  await runMigrations();
  await seedDatabase();
  app = await buildApp({ logger: false });
  await app.ready();
});
afterAll(async () => {
  await getDb().delete(users).where(inArray(users.id, made.map((p) => p.id)));
  await app.close();
  await closeDb();
});

it("ranks the best sets of the people one follows, without private workouts or strangers", async () => {
  const [me, strong, tied, stranger, blocked] = [await join("Me"), await join("Strong"), await join("Tied"), await join("Stranger"), await join("Blocked")];
  const [bench] = (await call(me, "GET", "/exercises?q=bench%20press")).json().exercises;
  const lift = async (who: Person, visibility: string, sets: object[], exercise = bench.id) => {
    const end = Date.now() - 86_400_000;
    const res = await call(who, "POST", "/workouts", {
      title: "Lift",
      start_time: new Date(end - 3600_000).toISOString(),
      end_time: new Date(end).toISOString(),
      duration_seconds: 3600,
      visibility,
      exercises: [{ exercise_id: exercise, sets }],
    });
    expect(res.statusCode).toBe(201);
  };
  await lift(me, "private", [{ weight_kg: 80, reps: 10 }, { weight_kg: 150, reps: 5, set_type: "warmup" }]);
  await lift(strong, "public", [{ weight_kg: 120, reps: 3 }]);
  await lift(strong, "private", [{ weight_kg: 200, reps: 1 }]);
  await lift(tied, "friends", [{ weight_kg: 80, reps: 5 }]);
  await lift(stranger, "public", [{ weight_kg: 300, reps: 1 }]);
  await lift(blocked, "public", [{ weight_kg: 250, reps: 1 }]);
  for (const p of [strong, tied, blocked]) expect((await call(me, "POST", "/social/friends/request", { user_id: p.id })).statusCode).toBeLessThan(300);
  expect((await call(blocked, "POST", `/social/blocks/${me.id}`)).statusCode).toBeLessThan(300);

  const board = (await call(me, "GET", `/exercises/${bench.id}/leaderboard`)).json();
  expect(board.entries.map((e: { rank: number; value: number; user: { display_name: string } }) => [e.rank, e.user.display_name, e.value])).toEqual([
    [1, "Strong", 120],
    [2, "Me", 80],
    [2, "Tied", 80],
  ]);
  expect(board.entries[1]).toMatchObject({ is_me: true, reps: 10 });
  expect(JSON.stringify(board)).not.toMatch(/email|timezone|time_zone/);

  const byMax = (await call(me, "GET", `/exercises/${bench.id}/leaderboard?by=one_rm`)).json();
  expect(byMax.entries.map((e: { rank: number }) => e.rank)).toEqual([1, 2, 3]);

  // Following goes one way: they do not see me
  const theirs = (await call(strong, "GET", `/exercises/${bench.id}/leaderboard`)).json();
  expect(theirs.entries).toHaveLength(1);

  const custom = (await call(strong, "POST", "/exercises", { name: "Secret lift", primary_muscle: "chest", equipment: "barbell" })).json().exercise;
  expect((await call(me, "GET", `/exercises/${custom.id}/leaderboard`)).statusCode).toBe(404);
});
