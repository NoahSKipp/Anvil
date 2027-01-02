import type { FastifyPluginAsync } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { and, desc, eq, isNotNull, isNull } from "drizzle-orm";
import { z } from "zod";
import { MAX_FAST_HOURS } from "@anvil/shared";
import { getDb } from "../db/client.js";
import { fasts } from "../db/schema.js";

const HOUR = 3_600_000;
/** How far back a start or end can be set, for someone who forgot to tap. */
const MAX_BACKDATE = 7 * 24 * HOUR;

const serialize = (f: typeof fasts.$inferSelect) => ({
  id: f.id,
  started_at: f.startedAt.toISOString(),
  ended_at: f.endedAt?.toISOString() ?? null,
  goal_hours: f.goalHours,
});

/** What is wrong with these times, if anything. A minute of slack for clocks that are a bit ahead. */
function wrongTimes(start: Date, end: Date | null = null): string | null {
  const latest = Date.now() + 60_000;
  if (start.getTime() > latest || (end && end.getTime() > latest)) return "That time is in the future.";
  if (end && end <= start) return "The end has to be after the start.";
  return null;
}
const tooOld = (start: Date) => (start.getTime() < Date.now() - MAX_BACKDATE ? "That is too long ago." : null);

export const fastingRoutes: FastifyPluginAsync = async (fastify) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();
  const common = { tags: ["Nutrition"], security: [{ bearerAuth: [] }] };
  const time = z.iso.datetime({ offset: true });
  const goal = z.number().int().min(8).max(MAX_FAST_HOURS);
  const params = z.object({ id: z.uuid() });

  app.get(
    "/",
    { preHandler: [app.authenticate(["nutrition:read"])], schema: { ...common, summary: "The running fast and the last ones" } },
    async (request) => {
      const db = getDb();
      const mine = eq(fasts.userId, request.auth.userId);
      const [current] = await db.select().from(fasts).where(and(mine, isNull(fasts.endedAt))).limit(1);
      const recent = await db
        .select()
        .from(fasts)
        .where(and(mine, isNotNull(fasts.endedAt)))
        .orderBy(desc(fasts.startedAt))
        .limit(7);
      return { current: current ? serialize(current) : null, recent: recent.map(serialize) };
    }
  );

  app.post(
    "/",
    {
      preHandler: [app.authenticate(["nutrition:write"])],
      schema: { ...common, summary: "Start a fast", body: z.object({ goal_hours: goal, started_at: time.optional() }) },
    },
    async (request, reply) => {
      const startedAt = request.body.started_at ? new Date(request.body.started_at) : new Date();
      const wrong = wrongTimes(startedAt) ?? tooOld(startedAt);
      if (wrong) return reply.code(400).send({ error: "bad_time", message: wrong });
      const [row] = await getDb()
        .insert(fasts)
        .values({ userId: request.auth.userId, startedAt, goalHours: request.body.goal_hours })
        .onConflictDoNothing()
        .returning();
      if (!row) return reply.code(409).send({ error: "running", message: "A fast is already running." });
      return reply.code(201).send({ fast: serialize(row) });
    }
  );

  app.patch(
    "/:id",
    {
      preHandler: [app.authenticate(["nutrition:write"])],
      schema: {
        ...common,
        summary: "End a fast, or correct its start, end or goal",
        params,
        body: z.object({ goal_hours: goal.optional(), started_at: time.optional(), ended_at: time.optional() }),
      },
    },
    async (request, reply) => {
      const db = getDb();
      const own = and(eq(fasts.id, request.params.id), eq(fasts.userId, request.auth.userId));
      const [old] = await db.select().from(fasts).where(own).limit(1);
      if (!old) return reply.code(404).send({ error: "not_found", message: "Fast not found." });
      const b = request.body;
      const startedAt = b.started_at ? new Date(b.started_at) : old.startedAt;
      const endedAt = b.ended_at ? new Date(b.ended_at) : old.endedAt;
      // One that was forgotten for longer than that can still be ended
      const wrong = wrongTimes(startedAt, endedAt) ?? (b.started_at ? tooOld(startedAt) : null);
      if (wrong) return reply.code(400).send({ error: "bad_time", message: wrong });
      const [row] = await db
        .update(fasts)
        .set({ startedAt, endedAt, goalHours: b.goal_hours ?? old.goalHours })
        .where(own)
        .returning();
      return { fast: serialize(row) };
    }
  );

  app.delete(
    "/:id",
    { preHandler: [app.authenticate(["nutrition:write"])], schema: { ...common, summary: "Delete a fast", params } },
    async (request, reply) => {
      const [row] = await getDb()
        .delete(fasts)
        .where(and(eq(fasts.id, request.params.id), eq(fasts.userId, request.auth.userId)))
        .returning({ id: fasts.id });
      return row ? { ok: true } : reply.code(404).send({ error: "not_found", message: "Fast not found." });
    }
  );
};
