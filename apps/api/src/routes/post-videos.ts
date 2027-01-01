import crypto from "node:crypto";
import type { FastifyPluginAsync } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { and, eq, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { PhotoDataUrlSchema } from "@anvil/shared";
import { getConfig } from "../config.js";
import { getDb } from "../db/client.js";
import { postVideos, workoutPosts } from "../db/schema.js";
import { limit } from "../services/rate-limit.js";
import { findVisiblePost } from "./social.js";

export const VIDEO_SECONDS = 30;
const URL_MINUTES = 60;
/** Players ask for the rest of the file; this much is read from the database at a time. */
const CHUNK = 1024 * 1024;

const sign = (postId: string, until: number) =>
  crypto.createHmac("sha256", getConfig().JWT_SECRET).update(`post-video:${postId}:${until}`).digest("base64url");

/** Address of a video that works for an hour. A video element can't send the sign-in along. */
export function videoUrl(postId: string): string {
  const until = Math.floor(Date.now() / 1000) + URL_MINUTES * 60;
  return `/api/v1/social/videos/${postId}?until=${until}&sig=${sign(postId, until)}`;
}

/** What the bytes say they are, whatever the upload claims. */
function kindOf(data: Buffer): "video/mp4" | "video/webm" | null {
  if (data.length > 12 && data.toString("latin1", 4, 8) === "ftyp") return "video/mp4";
  if (data.length > 4 && data.readUInt32BE(0) === 0x1a45dfa3) return "video/webm";
  return null;
}

const Details = z.object({
  seconds: z.coerce.number().min(0.5).max(VIDEO_SECONDS + 2),
  width: z.coerce.number().int().min(16).max(4096),
  height: z.coerce.number().int().min(16).max(4096),
  poster: PhotoDataUrlSchema.refine((v) => v.length <= 300_000, "The preview picture is too large."),
});

export const postVideoRoutes: FastifyPluginAsync = async (fastify) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();
  const maxBytes = getConfig().POST_VIDEO_MAX_MB * 1024 * 1024;
  const params = z.object({ id: z.uuid() });
  const session = app.authenticate([], { jwtOnly: true });

  app.get(
    "/video-limits",
    { preHandler: [session], schema: { tags: ["Social"], summary: "Whether posts can have a video here, and how large", security: [{ bearerAuth: [] }] } },
    async () => ({ enabled: maxBytes > 0, max_bytes: maxBytes, max_seconds: VIDEO_SECONDS })
  );

  app.post(
    "/posts/:id/video",
    {
      bodyLimit: Math.max(1, maxBytes) + 1024 * 1024,
      preHandler: [session, limit("video-upload", 20, 60)],
      schema: { tags: ["Social"], summary: "Add a short video to your own post (multipart: seconds, width, height, poster, then file)", security: [{ bearerAuth: [] }], params },
    },
    async (request, reply) => {
      if (maxBytes === 0) return reply.code(403).send({ error: "videos_off", message: "Videos are turned off on this server." });
      const db = getDb();
      const me = request.auth.userId;
      const [post] = await db
        .select({ id: workoutPosts.id })
        .from(workoutPosts)
        .where(and(eq(workoutPosts.id, request.params.id), eq(workoutPosts.userId, me)))
        .limit(1);
      if (!post) return reply.code(404).send({ error: "not_found", message: "Post not found." });

      const fields: Record<string, unknown> = {};
      let data: Buffer | null = null;
      for await (const part of request.parts({ limits: { fileSize: maxBytes, files: 1, fields: 10 } })) {
        if (part.type === "file") data = await part.toBuffer();
        else fields[part.fieldname] = part.value;
      }
      const details = Details.safeParse(fields);
      const mime = data && kindOf(data);
      if (!data || !mime || !details.success) return reply.code(400).send({ error: "bad_video", message: "This is not a video Anvil can show." });

      const [{ used }] = await db
        .select({ used: sql<string>`coalesce(sum(${postVideos.bytes}), 0)` })
        .from(postVideos)
        .innerJoin(workoutPosts, eq(workoutPosts.id, postVideos.postId))
        .where(and(eq(workoutPosts.userId, me), ne(postVideos.postId, post.id)));
      if (Number(used) + data.length > getConfig().POST_VIDEO_USER_MB * 1024 * 1024) {
        return reply.code(413).send({ error: "video_space", message: "Your space for videos is full. Remove the video from an older post first." });
      }
      const { seconds, ...rest } = details.data;
      const values = { ...rest, seconds: Math.max(1, Math.round(seconds)), mime, bytes: data.length, data, createdAt: new Date() };
      await db.insert(postVideos).values({ postId: post.id, ...values }).onConflictDoUpdate({ target: postVideos.postId, set: values });
      return reply.code(201).send({ ok: true });
    }
  );

  app.delete(
    "/posts/:id/video",
    { preHandler: [session], schema: { tags: ["Social"], summary: "Remove the video from your own post", security: [{ bearerAuth: [] }], params } },
    async (request, reply) => {
      const db = getDb();
      const [post] = await db
        .select({ id: workoutPosts.id })
        .from(workoutPosts)
        .where(and(eq(workoutPosts.id, request.params.id), eq(workoutPosts.userId, request.auth.userId)))
        .limit(1);
      if (!post) return reply.code(404).send({ error: "not_found", message: "Post not found." });
      await db.delete(postVideos).where(eq(postVideos.postId, post.id));
      return { ok: true };
    }
  );

  app.get(
    "/posts/:id/video",
    { preHandler: [session], schema: { tags: ["Social"], summary: "Address to play a post's video from, valid for an hour", security: [{ bearerAuth: [] }], params } },
    async (request, reply) => {
      const post = await findVisiblePost(request.params.id, request.auth.userId);
      if (!post) return reply.code(404).send({ error: "not_found", message: "Post not found." });
      return { url: videoUrl(post.id) };
    }
  );

  app.get(
    "/videos/:id",
    {
      schema: {
        tags: ["Social"],
        summary: "Play a video through a signed address",
        params,
        querystring: z.object({ until: z.coerce.number().int(), sig: z.string().max(100) }),
      },
    },
    async (request, reply) => {
      const { id } = request.params;
      const { until, sig } = request.query;
      const right = Buffer.from(sign(id, until));
      const given = Buffer.from(sig);
      if (until * 1000 < Date.now() || right.length !== given.length || !crypto.timingSafeEqual(right, given)) {
        return reply.code(403).send({ error: "expired", message: "This video address is no longer valid." });
      }
      const db = getDb();
      const [video] = await db.select({ mime: postVideos.mime, bytes: postVideos.bytes }).from(postVideos).where(eq(postVideos.postId, id)).limit(1);
      if (!video) return reply.code(404).send({ error: "not_found", message: "Video not found." });

      const asked = /^bytes=(\d*)-(\d*)$/.exec(request.headers.range ?? "");
      let from = 0;
      let to = video.bytes - 1;
      if (asked && (asked[1] || asked[2])) {
        if (asked[1]) {
          from = Number(asked[1]);
          to = Math.min(asked[2] ? Number(asked[2]) : to, from + CHUNK - 1, to);
        } else from = Math.max(0, video.bytes - Number(asked[2]));
        if (from > to) return reply.code(416).header("Content-Range", `bytes */${video.bytes}`).send();
        reply.code(206).header("Content-Range", `bytes ${from}-${to}/${video.bytes}`);
      }
      const [part] = await db
        .select({ data: sql<Buffer>`substring(${postVideos.data} from ${from + 1}::int for ${to - from + 1}::int)` })
        .from(postVideos)
        .where(eq(postVideos.postId, id));
      return reply.header("Accept-Ranges", "bytes").header("Cache-Control", "private, max-age=3600").type(video.mime).send(part?.data ?? Buffer.alloc(0));
    }
  );
};
