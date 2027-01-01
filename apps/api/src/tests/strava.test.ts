import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import { eq, inArray } from "drizzle-orm";
import { buildApp } from "../app.js";
import { closeDb, getDb } from "../db/client.js";
import { runMigrations } from "../db/migrate.js";
import { serverSettings, users, userStrava, workouts } from "../db/schema.js";
import { setText, wallTime } from "../services/strava.js";

type Person = { id: string; auth: Record<string, string> };
let app: FastifyInstance;
let me: Person;
let other: Person;
const calls: { url: string; method: string; form: Record<string, string>; auth?: string }[] = [];
let answer: (url: string) => Response | undefined = () => undefined;
const in6h = () => Math.floor(Date.now() / 1000) + 6 * 3600;
const call = (method: "GET" | "POST" | "PUT" | "DELETE", url: string, who: Person | null, payload?: object) =>
  app.inject({ method, url: `/api/v1${url}`, headers: who?.auth ?? {}, ...(payload ? { payload } : {}) });
const hash = (location: unknown) => new URLSearchParams(String(location).split("#")[1]);

beforeAll(async () => {
  await runMigrations();
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    calls.push({
      url,
      method: init.method ?? "GET",
      form: Object.fromEntries(init.body as URLSearchParams),
      auth: (init.headers as Record<string, string>)?.Authorization,
    });
    const given = answer(url);
    if (given) return given;
    if (url.endsWith("/oauth/token")) {
      return Response.json({ access_token: `access-${calls.length}`, refresh_token: "refresh-1", expires_at: in6h(), athlete: { firstname: "Sam", lastname: "Lee" } });
    }
    return Response.json({ id: 123456789012 }, { status: 201 });
  });
  app = await buildApp({ logger: false });
  const register = async (name: string): Promise<Person> => {
    const r = await app.inject({ method: "POST", url: "/api/v1/auth/register", payload: { email: `strava-${name}-${Date.now()}@anvil.local`, password: "StrongPassword123!", display_name: name } });
    return { id: r.json().user.id, auth: { Authorization: `Bearer ${r.json().token}` } };
  };
  me = await register("me");
  other = await register("other");
  await getDb().update(users).set({ isAdmin: true }).where(eq(users.id, me.id));
  await getDb().update(users).set({ isAdmin: false }).where(eq(users.id, other.id));
});
beforeEach(() => {
  calls.length = 0;
  answer = () => undefined;
});
afterAll(async () => {
  await getDb().delete(serverSettings).where(eq(serverSettings.key, "strava"));
  await getDb().delete(workouts).where(inArray(workouts.userId, [me.id, other.id]));
  await getDb().delete(users).where(inArray(users.id, [me.id, other.id]));
  await app.close();
  await closeDb();
  vi.unstubAllGlobals();
});

async function connect(who: Person, finishAs = who, scope = "read,activity:write") {
  const { path } = (await call("POST", "/settings/strava/start", who, { platform: "web" })).json();
  const start = await app.inject({ method: "GET", url: path });
  const state = new URL(String(start.headers.location)).searchParams.get("state")!;
  const cookie = start.cookies.find((c) => c.name === "anvil_strava")!.value;
  const back = await app.inject({ method: "GET", url: `/api/v1/settings/strava/callback?${new URLSearchParams({ code: "the-code", state, scope })}`, cookies: { anvil_strava: cookie } });
  const token = hash(back.headers.location).get("strava_token");
  return { start, state, back, token, done: token ? await call("POST", "/settings/strava/connect", finishAs, { token }) : null };
}
async function finish(body: object = {}) {
  const start = await call("POST", "/workouts/active", me, { title: "Push day" });
  const id = start.json().workout.id as string;
  const r = await call("POST", `/workouts/active/${id}/finish`, me, {
    title: "Push day",
    description: "Felt strong",
    duration_seconds: 1800,
    exercises: [{ exercise_slug: "push-up", notes: "secret note", sets: [{ reps: 12, is_completed: true }, { reps: 10, is_completed: false }] }],
    ...body,
  });
  expect(r.statusCode).toBe(200);
  return { id, strava: r.json().strava };
}

it("lets only administrators enter the keys, and never shows the secret", async () => {
  expect((await call("PUT", "/settings/strava/keys", other, { client_id: "123", client_secret: "abcdefghijkl" })).statusCode).toBe(403);
  const r = await call("PUT", "/settings/strava/keys", me, { client_id: "123", client_secret: "abcdefghijkl" });
  expect(r.json()).toMatchObject({ available: true, connected: false, server: { client_id: "123", from_env: false } });
  expect(r.body).not.toContain("abcdefghijkl");
  expect((await call("GET", "/settings/strava", other)).json()).toMatchObject({ available: true, server: null });
});

it("connects only the person who started it, in the same browser, with the permission to upload", async () => {
  const { start, state, done } = await connect(other, me);
  const url = new URL(String(start.headers.location));
  expect(url.origin + url.pathname).toBe("https://www.strava.com/oauth/authorize");
  expect(url.searchParams.get("scope")).toBe("read,activity:write");
  expect(url.href).not.toContain("abcdefghijkl");
  expect(done!.statusCode).toBe(400);
  const elsewhere = await app.inject({ method: "GET", url: `/api/v1/settings/strava/callback?${new URLSearchParams({ code: "x", state, scope: "activity:write" })}` });
  expect(hash(elsewhere.headers.location).get("strava_token")).toBeNull();
  expect((await connect(me, me, "read")).token).toBeNull();
  expect(calls).toHaveLength(0);

  const ok = await connect(me);
  expect(ok.done!.json()).toMatchObject({ connected: true, enabled: true, athlete: "Sam Lee" });
  expect(calls[0].form).toEqual({ client_id: "123", client_secret: "abcdefghijkl", code: "the-code", grant_type: "authorization_code" });
  const [row] = await getDb().select().from(userStrava).where(eq(userStrava.userId, me.id));
  expect(JSON.stringify(row)).not.toContain("access-");
});

it("sends a finished workout once, updates it after edits, and keeps private ones", async () => {
  const { id, strava } = await finish();
  expect(strava).toEqual({ status: "synced" });
  const sent = calls.find((c) => c.url.endsWith("/api/v3/activities"))!;
  expect(sent).toMatchObject({ method: "POST", form: { name: "Push day", sport_type: "WeightTraining", elapsed_time: "1800" } });
  expect(sent.auth).toMatch(/^Bearer access-/);
  expect(sent.form.description).toMatch(/^Felt strong\n\n.+: 12 reps\n\nLogged with Anvil$/);
  expect(sent.form.start_date_local).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);

  calls.length = 0;
  await call("PUT", `/workouts/${id}`, me, { title: "Renamed" });
  expect(calls.map((c) => [c.method, c.url, c.form.name])).toEqual([["PUT", "https://www.strava.com/api/v3/activities/123456789012", "Renamed"]]);

  calls.length = 0;
  expect((await finish({ is_private: true })).strava.status).toBe("skipped");
  await call("PUT", "/settings/strava", me, { enabled: false });
  expect((await finish()).strava.status).toBe("skipped");
  expect(calls).toHaveLength(0);
  await call("PUT", "/settings/strava", me, { enabled: true });
});

it("keeps the workout when Strava fails, and can send it again", async () => {
  answer = (url) => (url.endsWith("/activities") ? new Response("", { status: 429 }) : undefined);
  const { id, strava } = await finish();
  expect(strava).toMatchObject({ status: "failed", error: expect.stringContaining("Try again later") });
  expect((await call("GET", `/workouts/${id}`, me)).json().workout.strava_sync_status).toBe("failed");
  expect((await call("POST", `/workouts/${id}/strava-sync`, other)).statusCode).toBe(400);
  answer = () => undefined;
  calls.length = 0;
  const both = await Promise.all([call("POST", `/workouts/${id}/strava-sync`, me), call("POST", `/workouts/${id}/strava-sync`, me)]);
  expect(both.some((r) => r.statusCode === 200)).toBe(true);
  expect(calls.filter((c) => c.method === "POST" && c.url.endsWith("/activities"))).toHaveLength(1);
});

it("renews the token, and asks to connect again when that is refused", async () => {
  const expire = () => getDb().update(userStrava).set({ expiresAt: new Date() }).where(eq(userStrava.userId, me.id));
  await expire();
  expect((await finish()).strava.status).toBe("synced");
  expect(calls[0].form).toMatchObject({ grant_type: "refresh_token", refresh_token: "refresh-1" });
  await expire();
  answer = (url) => (url.endsWith("/oauth/token") ? Response.json({ message: "Bad Request" }, { status: 400 }) : undefined);
  expect((await finish()).strava.error).toContain("Connect it again");
});

it("disconnects on both sides", async () => {
  expect((await call("DELETE", "/settings/strava", me)).json().connected).toBe(false);
  expect(calls.at(-1)!.url).toBe("https://www.strava.com/oauth/deauthorize");
  expect((await finish()).strava.status).toBe("skipped");
});

it("writes times and sets the way Strava shows them", () => {
  expect(wallTime(new Date("2027-01-01T02:30:00Z"), "America/Bogota")).toBe("2026-12-31T21:30:00Z");
  expect(wallTime(new Date("2026-07-01T22:05:09Z"), "Europe/Berlin")).toBe("2026-07-02T00:05:09Z");
  const none = { weightKg: null, reps: null, distanceKm: null, durationSeconds: null };
  expect(setText({ ...none, weightKg: 80, reps: 8 }, "kg")).toBe("80 kg × 8");
  expect(setText({ ...none, weightKg: 100, reps: 5 }, "lb")).toBe("220.5 lb × 5");
  expect(setText({ ...none, durationSeconds: 65 }, "kg")).toBe("1:05");
  expect(setText({ ...none, distanceKm: 2.5, durationSeconds: 600 }, "kg")).toBe("2.5 km, 10:00");
});
