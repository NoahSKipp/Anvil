import type { FastifyPluginAsync } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { and, asc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { SavedMealSchema } from "@anvil/shared";
import { getDb } from "../db/client.js";
import { savedMeals } from "../db/schema.js";

const MAX_MEALS = 200;

const serialize = (m: typeof savedMeals.$inferSelect) => ({
  id: m.id,
  name: m.name,
  items: m.items,
  updated_at: m.updatedAt.toISOString(),
});

/** Meals someone puts together once and logs in one go. */
export const mealsRoutes: FastifyPluginAsync = async (fastify) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();
  const common = { tags: ["Nutrition"], security: [{ bearerAuth: [] }] };
  const params = z.object({ id: z.uuid() });
  const gone = { error: "not_found", message: "Meal not found." };

  app.get(
    "/",
    { preHandler: [app.authenticate(["nutrition:read"])], schema: { ...common, summary: "List saved meals" } },
    async (request) => {
      const rows = await getDb()
        .select()
        .from(savedMeals)
        .where(eq(savedMeals.userId, request.auth.userId))
        .orderBy(asc(sql`lower(${savedMeals.name})`));
      return { meals: rows.map(serialize) };
    }
  );

  app.post(
    "/",
    { preHandler: [app.authenticate(["nutrition:write"])], schema: { ...common, summary: "Save a meal", body: SavedMealSchema } },
    async (request, reply) => {
      const db = getDb();
      const userId = request.auth.userId;
      if ((await db.$count(savedMeals, eq(savedMeals.userId, userId))) >= MAX_MEALS) {
        return reply.code(409).send({ error: "too_many", message: `You can save up to ${MAX_MEALS} meals.` });
      }
      const [row] = await db.insert(savedMeals).values({ userId, ...request.body }).returning();
      return reply.code(201).send({ meal: serialize(row) });
    }
  );

  app.put(
    "/:id",
    { preHandler: [app.authenticate(["nutrition:write"])], schema: { ...common, summary: "Change a saved meal", params, body: SavedMealSchema } },
    async (request, reply) => {
      const [row] = await getDb()
        .update(savedMeals)
        .set({ ...request.body, updatedAt: new Date() })
        .where(and(eq(savedMeals.id, request.params.id), eq(savedMeals.userId, request.auth.userId)))
        .returning();
      return row ? { meal: serialize(row) } : reply.code(404).send(gone);
    }
  );

  app.delete(
    "/:id",
    { preHandler: [app.authenticate(["nutrition:write"])], schema: { ...common, summary: "Delete a saved meal", params } },
    async (request, reply) => {
      const [row] = await getDb()
        .delete(savedMeals)
        .where(and(eq(savedMeals.id, request.params.id), eq(savedMeals.userId, request.auth.userId)))
        .returning({ id: savedMeals.id });
      return row ? { ok: true } : reply.code(404).send(gone);
    }
  );
};
