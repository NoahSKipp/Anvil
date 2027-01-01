import type { FastifyPluginAsync } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { getDb, type Database } from "../db/client.js";
import { routineLinks, routines, users } from "../db/schema.js";
import { ownExercise } from "../services/custom-exercises.js";
import { isBlockedEitherWay } from "../services/moderation.js";
import { limit } from "../services/rate-limit.js";
import { copyRoutine, hydrateRoutines } from "./routines.js";

const params = z.object({ token: z.string().regex(/^[\w-]{20,40}$/) });
const gone = { error: "not_found", message: "This link doesn't work anymore. Ask for a new one." };

async function findShared(token: string) {
  const db = getDb();
  const [row] = await db
    .select({ routine: routines, by: users.displayName })
    .from(routineLinks)
    .innerJoin(routines, eq(routines.id, routineLinks.routineId))
    .innerJoin(users, eq(users.id, routines.userId))
    .where(and(eq(routineLinks.token, token), isNull(users.suspendedAt)))
    .limit(1);
  if (!row) return null;
  const [source] = await hydrateRoutines(db, [row.routine]);
  return { ...row, source };
}

/** Routines opened through a link. Whoever has the link can look, without an account. */
export const sharedRoutinesRoutes: FastifyPluginAsync = async (fastify) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();

  app.get(
    "/:token",
    { preHandler: [limit("shared-routine", 60, 5)], schema: { tags: ["Routines"], summary: "Look at a routine shared by link. Weights are left out.", params } },
    async (request, reply) => {
      const found = await findShared(request.params.token);
      if (!found) return reply.code(404).send(gone);
      return {
        routine: {
          name: found.source.name,
          notes: found.source.notes,
          shared_by: found.by,
          exercises: found.source.exercises.map((e) => ({
            exercise_name: e.exercise_name,
            exercise_slug: e.exercise_slug,
            primary_muscle: e.primary_muscle,
            equipment: e.equipment,
            tracking_type: e.tracking_type,
            image_urls: e.image_urls,
            superset_id: e.superset_id,
            rest_seconds: e.rest_seconds,
            notes: e.notes,
            sets: e.sets.map(({ id: _id, target_weight_kg: _w, ...s }) => s),
          })),
        },
      };
    }
  );

  app.post(
    "/:token/add",
    {
      preHandler: [app.authenticate(["routines:write"]), limit("copy", 60, 60)],
      schema: { tags: ["Routines"], summary: "Save a shared routine among your own", security: [{ bearerAuth: [] }], params },
    },
    async (request, reply) => {
      const me = request.auth.userId;
      const found = await findShared(request.params.token);
      if (!found || (found.routine.userId !== me && (await isBlockedEitherWay(found.routine.userId, me)))) return reply.code(404).send(gone);
      const db = getDb();
      const copy = await db.transaction(async (tx) => {
        const t = tx as unknown as Database;
        const ids = new Map<string, string>();
        for (const e of found.source.exercises) if (!ids.has(e.exercise_id)) ids.set(e.exercise_id, await ownExercise(t, me, e.exercise_id));
        return copyRoutine(
          t,
          {
            ...found.source,
            exercises: found.source.exercises.map((e) => ({ ...e, exercise_id: ids.get(e.exercise_id)!, sets: e.sets.map((s) => ({ ...s, target_weight_kg: null })) })),
          },
          { userId: me }
        );
      });
      const [routine] = await hydrateRoutines(db, [copy]);
      return reply.code(201).send({ routine });
    }
  );
};
