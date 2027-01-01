import { afterAll, beforeAll, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { eq, inArray } from "drizzle-orm";
import { buildApp } from "../app.js";
import { closeDb, getDb } from "../db/client.js";
import { runMigrations } from "../db/migrate.js";
import { postVideos, users, workouts } from "../db/schema.js";

type Person = { id: string; auth: Record<string, string> };
let app: FastifyInstance;
let owner: Person;
let other: Person;
let postId: string;
const POSTER = "data:image/jpeg;base64,/9j/4AAQ";
const call = (method: "GET" | "POST" | "PATCH" | "DELETE", url: string, who: Person | null, payload?: object) =>
  app.inject({ method, url: `/api/v1${url}`, headers: who?.auth ?? {}, ...(payload ? { payload } : {}) });
const mp4 = (size: number) => {
  const b = Buffer.alloc(size, 7);
  b.write("ftypisom", 4, "latin1");
  for (let i = 12; i < size; i++) b[i] = i % 251;
  return b;
};
const upload = (who: Person, id: string, file: Buffer, fields: Record<string, string> = {}) => {
  const all = { seconds: "12.4", width: "720", height: "1280", poster: POSTER, ...fields };
  const payload = Buffer.concat([
    Buffer.from(Object.entries(all).map(([k, v]) => `--XX\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`).join("") + `--XX\r\nContent-Disposition: form-data; name="file"; filename="c.mp4"\r\nContent-Type: video/mp4\r\n\r\n`),
    file,
    Buffer.from("\r\n--XX--\r\n"),
  ]);
  return app.inject({ method: "POST", url: `/api/v1/social/posts/${id}/video`, headers: { ...who.auth, "content-type": "multipart/form-data; boundary=XX" }, payload });
};

beforeAll(async () => {
  process.env.POST_VIDEO_MAX_MB = "3";
  process.env.POST_VIDEO_USER_MB = "4";
  const { resetConfigForTests } = await import("../config.js");
  resetConfigForTests();
  await runMigrations();
  app = await buildApp({ logger: false });
  const register = async (name: string): Promise<Person> => {
    const r = await app.inject({ method: "POST", url: "/api/v1/auth/register", payload: { email: `vid-${name}-${Date.now()}@anvil.local`, password: "StrongPassword123!", display_name: name } });
    return { id: r.json().user.id, auth: { Authorization: `Bearer ${r.json().token}` } };
  };
  owner = await register("owner");
  other = await register("other");
  postId = await post();
});
const post = async () => {
  const at = new Date().toISOString();
  const r = await call("POST", "/workouts", owner, { title: "Filmed", start_time: at, end_time: at, duration_seconds: 600, exercises: [{ exercise_slug: "push-up", sets: [{ reps: 10 }] }] });
  return r.json().post_id as string;
};
afterAll(async () => {
  await getDb().delete(workouts).where(eq(workouts.userId, owner.id));
  await getDb().delete(users).where(inArray(users.id, [owner.id, other.id]));
  await app.close();
  await closeDb();
});

it("takes a video for your own post only, and only real videos", async () => {
  expect((await call("GET", "/social/video-limits", owner)).json()).toEqual({ enabled: true, max_bytes: 3 * 1024 * 1024, max_seconds: 30 });
  expect((await upload(other, postId, mp4(5000))).statusCode).toBe(404);
  expect((await upload(owner, postId, Buffer.from("<html><script>alert(1)</script></html>"))).statusCode).toBe(400);
  expect((await upload(owner, postId, mp4(5000), { seconds: "90" })).statusCode).toBe(400);
  expect((await upload(owner, postId, mp4(5000), { poster: "javascript:alert(1)" })).statusCode).toBe(400);
  expect((await upload(owner, postId, mp4(3.2 * 1024 * 1024))).statusCode).toBe(413);
  expect((await upload(owner, postId, mp4(2_500_000))).statusCode).toBe(201);
  const feed = (await call("GET", `/social/posts/${postId}`, other)).json().post;
  expect(feed.video).toEqual({ poster: POSTER, seconds: 12, width: 720, height: 1280 });
});

it("plays in parts through a signed address", async () => {
  expect((await call("GET", `/social/posts/${postId}/video`, null)).statusCode).toBe(401);
  const url: string = (await call("GET", `/social/posts/${postId}/video`, other)).json().url;
  const get = (range?: string, u = url) => app.inject({ method: "GET", url: u, headers: range ? { range } : {} });
  const file = mp4(2_500_000);
  const whole = await get();
  expect(whole.statusCode).toBe(200);
  expect(whole.headers["content-type"]).toBe("video/mp4");
  expect(whole.rawPayload.equals(file)).toBe(true);
  const first = await get("bytes=0-");
  expect(first.statusCode).toBe(206);
  expect(first.headers["content-range"]).toBe("bytes 0-1048575/2500000");
  const mid = await get("bytes=1048570-1048579");
  expect(mid.rawPayload.equals(file.subarray(1048570, 1048580))).toBe(true);
  const tail = await get("bytes=-10");
  expect(tail.headers["content-range"]).toBe("bytes 2499990-2499999/2500000");
  expect(tail.rawPayload.equals(file.subarray(-10))).toBe(true);
  expect((await get("bytes=2500000-")).statusCode).toBe(416);
  expect((await get(undefined, url.replace(/sig=.{4}/, "sig=AAAA"))).statusCode).toBe(403);
  expect((await get(undefined, url.replace(/until=\d+/, "until=99999999999"))).statusCode).toBe(403);
});

it("follows the visibility of the post, and has a limit per person", async () => {
  await call("PATCH", `/social/posts/${postId}`, owner, { visibility: "private" });
  expect((await call("GET", `/social/posts/${postId}/video`, other)).statusCode).toBe(404);
  expect((await call("GET", `/social/posts/${postId}/video`, owner)).statusCode).toBe(200);

  const second = await post();
  expect((await upload(owner, second, mp4(2_000_000))).json()).toMatchObject({ error: "video_space" });
  // Replacing its own video is fine
  expect((await upload(owner, postId, mp4(2_900_000))).statusCode).toBe(201);
  expect((await call("DELETE", `/social/posts/${postId}/video`, other)).statusCode).toBe(404);
  expect((await call("DELETE", `/social/posts/${postId}/video`, owner)).statusCode).toBe(200);
  expect((await upload(owner, second, mp4(2_000_000))).statusCode).toBe(201);
  expect((await call("DELETE", `/social/posts/${second}`, owner)).statusCode).toBe(200);
  expect(await getDb().select().from(postVideos).where(inArray(postVideos.postId, [postId, second]))).toHaveLength(0);
});
