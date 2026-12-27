import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DayNutrition } from "../types";

const store = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => store.set(k, v),
  removeItem: (k: string) => store.delete(k),
});
vi.stubGlobal("window", { dispatchEvent: () => true, location: { origin: "http://x" } });

const { apiDelete, apiGet, apiPatch, apiPost, apiPut, sendFinishedWorkout, sendTracked, setStoredToken, ApiError } = await import("../api");
const { OfflineError, checkConnection, useConnection } = await import("./connection");
const { useWaiting, isWaitingFor, retryRefused } = await import("./waiting");

const token = (sub: string) => `h.${btoa(JSON.stringify({ sub }))}.s`;
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

let up = true;
/** Answers that never arrive although the server did its work */
let loseAnswers = 0;
let calls: { method: string; path: string; body: any }[] = [];
let answer: (method: string, path: string, body: any) => Response;

const emptyDay = (date: string): DayNutrition => ({
  date,
  target_mode: "split",
  day_type: "rest",
  day_type_source: "default",
  burned_calories_kcal: 0,
  target: { calories_kcal: 2000, protein_g: 150, carbs_g: 200, fat_g: 70, fiber_g: 30, sugar_g: 50, sodium_mg: 2300, water_ml: 3000 },
  totals: { calories_kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0, fiber_g: 0, sugar_g: 0, sodium_mg: 0, water_ml: 0 },
  meals: { breakfast: [], lunch: [], dinner: [], snacks: [] },
  water_logs: [],
});
const dayPath = (d: string) => `/api/v1/nutrition/logs?from=${d}&to=${d}`;
const getDay = async (d: string) => (await apiGet<{ days: DayNutrition[] }>(dayPath(d))).days[0];
const rice = { logged_date: "2026-05-01", meal_slot: "lunch", name: "Rice", quantity: 1, calories_kcal: 300, protein_g: 6 };
const tracked = () => calls.filter((c) => c.method !== "GET");

let n = 0;
beforeEach(() => {
  up = true;
  loseAnswers = 0;
  calls = [];
  useConnection.setState({ offline: false, dismissed: false });
  setStoredToken(token(`user-${n++}`));
  answer = (method, path, body) => {
    if (path.startsWith("/api/v1/nutrition/logs") && method === "GET") return json({ days: [emptyDay("2026-05-01")] });
    if (path === "/api/v1/nutrition/logs") return json({ entries: (body.entries ?? [body]).map((e: { id: string }) => ({ id: e.id })) }, 201);
    return json({ ok: true, status: "ok" });
  };
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    if (!up) throw new TypeError("Failed to fetch");
    const method = init.method ?? "GET";
    if (url === "/health") return json({ status: "ok" });
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method, path: url, body });
    const res = answer(method, url, body);
    if (loseAnswers > 0 && method !== "GET") {
      loseAnswers--;
      throw new TypeError("connection reset");
    }
    return res;
  });
});
afterEach(() => useWaiting.setState({ items: [], sent: 0 }));

const goOffline = async () => {
  up = false;
  await checkConnection();
};
const goOnline = async () => {
  up = true;
  await checkConnection();
  return sendTracked();
};

describe("tracking without a connection", () => {
  it("shows food, water and edits at once and sends them in order later", async () => {
    await getDay("2026-05-01");
    await goOffline();
    expect(useConnection.getState().offline).toBe(true);

    const { entry } = await apiPost<{ entry: { id: string } }>("/api/v1/nutrition/logs", rice);
    const { log } = await apiPost<{ log: { id: string } }>("/api/v1/nutrition/water", { logged_date: "2026-05-01", amount_ml: 250 });
    await apiPost("/api/v1/nutrition/water", { logged_date: "2026-05-01", amount_ml: 500 });
    await apiDelete(`/api/v1/nutrition/water/${log.id}`);
    await apiPatch(`/api/v1/nutrition/logs/${entry.id}`, { quantity: 2, meal_slot: "dinner", logged_date: "2026-05-01" });

    const day = await getDay("2026-05-01");
    expect(day.meals.lunch).toEqual([]);
    expect(day.meals.dinner[0]).toMatchObject({ id: entry.id, quantity: 2, calories_kcal: 600, waiting: true });
    expect(day.totals).toMatchObject({ calories_kcal: 600, protein_g: 12, water_ml: 500 });
    expect(tracked()).toEqual([]);

    expect(await goOnline()).toHaveLength(5);
    expect(tracked().map((c) => c.method)).toEqual(["POST", "POST", "POST", "DELETE", "PATCH"]);
    expect(tracked()[0].body).toMatchObject({ id: entry.id, logged_at: expect.stringMatching(/^\d{4}-/) });
    expect(useWaiting.getState().items).toEqual([]);
  });

  it("moves an entry to another day, also one the server already had", async () => {
    const old = { ...rice, id: "11111111-1111-4111-8111-111111111111", logged_at: "2026-05-01T10:00:00.000Z" };
    answer = () => json({ days: [{ ...emptyDay("2026-05-01"), meals: { breakfast: [], lunch: [old], dinner: [], snacks: [] } }] });
    await getDay("2026-05-01");
    await goOffline();
    await apiPatch(`/api/v1/nutrition/logs/${old.id}`, { logged_date: "2026-05-02" });
    expect((await getDay("2026-05-01")).meals.lunch).toEqual([]);
    expect((await getDay("2026-05-02")).meals.lunch[0].name).toBe("Rice");
  });

  it("opens a new day with the known goal", async () => {
    await getDay("2026-05-01");
    await goOffline();
    expect(await getDay("2026-05-03")).toMatchObject({ date: "2026-05-03", target: { calories_kcal: 2000 }, totals: { calories_kcal: 0 } });
  });

  it("switches the day type with the saved goals", async () => {
    answer = (_m, path) =>
      path.includes("goals")
        ? json({ goals: [{ day_type: "training", ...emptyDay("x").target, calories_kcal: 2600 }] })
        : json({ days: [emptyDay("2026-05-01")] });
    await apiGet("/api/v1/nutrition/goals");
    await getDay("2026-05-01");
    await goOffline();
    await apiPut("/api/v1/nutrition/day-type", { date: "2026-05-01", day_type: "training" });
    expect(await getDay("2026-05-01")).toMatchObject({ day_type: "training", target: { calories_kcal: 2600 } });
  });

  it("sends the same id again when only the answer got lost, and shows the entry once", async () => {
    await getDay("2026-05-01");
    loseAnswers = 1;
    await apiPost("/api/v1/nutrition/logs", rice);
    await vi.waitFor(() => expect(tracked()).toHaveLength(1));
    await sendTracked();
    const ids = tracked().map((c) => c.body.id);
    expect(ids).toHaveLength(2);
    expect(ids[0]).toBe(ids[1]);
    const saved = { ...rice, id: ids[0], logged_at: "2026-05-01T10:00:00.000Z" };
    answer = () => json({ days: [{ ...emptyDay("2026-05-01"), meals: { breakfast: [], lunch: [saved], dinner: [], snacks: [] } }] });
    expect((await getDay("2026-05-01")).meals.lunch).toHaveLength(1);
  });

  it("uses the server's ids when it is an older one", async () => {
    await goOffline();
    const { entry } = await apiPost<{ entry: { id: string } }>("/api/v1/nutrition/logs", rice);
    await apiDelete(`/api/v1/nutrition/logs/${entry.id}`);
    answer = (m) => (m === "POST" ? json({ entries: [{ id: "server-id" }] }, 201) : json({ ok: true }));
    await goOnline();
    expect(tracked()[1].path).toBe("/api/v1/nutrition/logs/server-id");
  });

  it("keeps what the server refuses and sends the rest", async () => {
    await goOffline();
    const { entry } = await apiPost<{ entry: { id: string } }>("/api/v1/nutrition/logs", rice);
    await apiPatch(`/api/v1/nutrition/logs/${entry.id}`, { quantity: 3 });
    await apiPost("/api/v1/nutrition/water", { logged_date: "2026-05-01", amount_ml: 250 });
    const normal = answer;
    answer = (m, p, b) => (p.includes("/logs") && m === "POST" ? json({ message: "Too much rice" }, 400) : normal(m, p, b));
    expect((await goOnline()).map((i) => i.kind)).toEqual(["water"]);
    expect(useWaiting.getState().items.map((i) => i.error)).toEqual(["Too much rice", "Too much rice"]);
    expect(tracked().some((c) => c.method === "PATCH")).toBe(false);

    answer = normal;
    await retryRefused();
    expect(await sendTracked()).toHaveLength(2);
    expect(useWaiting.getState().items).toEqual([]);
  });

  it("stops at a server error and goes on later; a missing entry counts as done", async () => {
    await goOffline();
    await apiDelete("/api/v1/nutrition/water/22222222-2222-4222-8222-222222222222");
    await apiPost("/api/v1/nutrition/logs", rice);
    answer = (m) => (m === "DELETE" ? json({ message: "gone" }, 404) : json({ message: "oops" }, 500));
    expect(await goOnline()).toHaveLength(1);
    expect(useWaiting.getState().items[0].error).toBeUndefined();
    for (let i = 0; i < 3; i++) await sendTracked();
    expect(useWaiting.getState().items[0].error).toBe("oops");
  });

  it("never sends or shows entries under another account", async () => {
    await goOffline();
    setStoredToken(token("anna"));
    await apiPost("/api/v1/nutrition/logs", rice);
    setStoredToken(null);
    setStoredToken(token("ben"));
    expect(await goOnline()).toEqual([]);
    expect(tracked()).toEqual([]);
    setStoredToken(null);
    setStoredToken(token("anna"));
    expect(await sendTracked()).toHaveLength(1);
  });

  it("keeps a finished workout with its real end and lists it", async () => {
    answer = () => json({ workouts: [], ok: true });
    await apiGet("/api/v1/workouts?limit=100");
    await goOffline();
    const w = { id: "33333333-3333-4333-8333-333333333333", start_time: "2026-05-01T10:00:00.000Z", title: "Push" };
    const res = await sendFinishedWorkout<{ waiting: boolean }>(w.id, { title: "Push" }, w as never);
    expect(res.waiting).toBe(true);
    expect(isWaitingFor(w.id)).toBe(true);
    expect((await apiGet<{ workouts: { id: string }[] }>("/api/v1/workouts?limit=5")).workouts.map((x) => x.id)).toEqual([w.id]);
    await goOnline();
    expect(tracked()[0]).toMatchObject({ path: `/api/v1/workouts/active/${w.id}/finish`, body: { end_time: expect.any(String) } });
  });
});

describe("reading without a connection", () => {
  it("finds foods and barcodes this device has seen", async () => {
    const foods = [
      { id: "a", name: "Greek Yoghurt", brand: "Farm", barcode: "123", source: "custom" },
      { id: "b", name: "Oats", brand: null, barcode: null, source: "usda" },
    ];
    answer = () => json({ foods });
    await apiGet("/api/v1/foods/search?q=&source=all&remote=false");
    await goOffline();
    const found = await apiGet<{ foods: { id: string }[] }>("/api/v1/foods/search?q=farm%20yog&source=all&remote=true");
    expect(found.foods.map((f) => f.id)).toEqual(["a"]);
    expect((await apiGet<{ food: { id: string } }>("/api/v1/foods/barcode/123")).food.id).toBe("a");
    await expect(apiGet("/api/v1/foods/barcode/999")).rejects.toBeInstanceOf(OfflineError);
  });

  it("finds what was eaten before, as one serving", async () => {
    const eaten = { ...rice, id: "e", food_id: "f", brand: null, quantity: 2, serving_size: 50, serving_unit: "g" };
    answer = () => json({ days: [{ ...emptyDay("2026-05-01"), meals: { breakfast: [], lunch: [eaten], dinner: [], snacks: [] } }] });
    await getDay("2026-05-01");
    await goOffline();
    const { foods } = await apiGet<{ foods: unknown[] }>("/api/v1/foods/search?q=ric&source=all&remote=true");
    expect(foods).toEqual([expect.objectContaining({ id: "f", serving_size: 50, calories_kcal: 150, protein_g: 3 })]);
  });

  it("says so for things that need the server", async () => {
    await goOffline();
    await expect(apiPost("/api/v1/nutrition/ai-parse", { text: "x" })).rejects.toThrow("You're offline");
    await expect(apiGet("/api/v1/settings/ai")).rejects.toBeInstanceOf(OfflineError);
  });

  it("treats a proxy's error page as offline, but the server's own error as an answer", async () => {
    answer = () => new Response("<html>Bad gateway</html>", { status: 502, headers: { "content-type": "text/html" } });
    await expect(apiGet("/api/v1/settings/ai")).rejects.toBeInstanceOf(OfflineError);
    answer = () => json({ message: "AI provider is down" }, 502);
    await expect(apiGet("/api/v1/settings/ai")).rejects.toBeInstanceOf(ApiError);
  });

  it("forgets saved data on sign-out", async () => {
    await getDay("2026-05-01");
    const mine = localStorage.getItem("anvil_jwt_token");
    setStoredToken(null);
    setStoredToken(mine);
    await goOffline();
    await expect(getDay("2026-05-01")).rejects.toBeInstanceOf(OfflineError);
  });
});
