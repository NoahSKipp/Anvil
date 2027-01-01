import crypto from "node:crypto";
import type { FastifyPluginAsync, FastifyRequest } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { and, desc, eq, isNotNull } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../db/client.js";
import { users, userStrava, workouts } from "../db/schema.js";
import { decryptSecret, encryptSecret } from "../services/crypto.js";
import { limit } from "../services/rate-limit.js";
import { connectStrava, disconnectStrava, saveStravaKeys, stravaAuthorizeUrl, StravaError, stravaKeys } from "../services/strava.js";
import { requireAdmin } from "./admin-foods.js";
import { buildAuthRedirect, resolvePublicBaseUrl } from "./auth.js";

const PATH = "/api/v1/settings/strava";
const COOKIE = "anvil_strava";
const PlatformSchema = z.enum(["web", "android"]).default("web");

async function view(request: FastifyRequest) {
  const db = getDb();
  const userId = request.auth.userId;
  const keys = await stravaKeys();
  const [me] = await db.select({ isAdmin: users.isAdmin }).from(users).where(eq(users.id, userId)).limit(1);
  const [row] = await db.select().from(userStrava).where(eq(userStrava.userId, userId)).limit(1);
  const [last] = await db
    .select({ title: workouts.title, status: workouts.stravaSyncStatus, error: workouts.stravaSyncError, at: workouts.stravaSyncedAt })
    .from(workouts)
    .where(and(eq(workouts.userId, userId), isNotNull(workouts.stravaSyncedAt)))
    .orderBy(desc(workouts.stravaSyncedAt))
    .limit(1);
  return {
    available: keys !== null,
    connected: Boolean(row),
    enabled: row?.enabled ?? false,
    athlete: row?.athleteName ?? null,
    last_sync: row && last ? { workout: last.title, status: last.status, error: last.error, at: last.at!.toISOString() } : null,
    server: me?.isAdmin
      ? { client_id: keys?.clientId ?? "", from_env: keys?.fromEnv ?? false, callback_domain: new URL(resolvePublicBaseUrl(request)).hostname }
      : null,
  };
}

export const stravaRoutes: FastifyPluginAsync = async (fastify) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();
  const signedIn = app.authenticate([], { jwtOnly: true });
  const doc = (summary: string) => ({ tags: ["Settings"], summary, security: [{ bearerAuth: [] }] });
  const readTicket = <T extends object>(token: string | undefined, kind: string): T | null => {
    try {
      const payload = app.jwt.verify<T & { kind?: string }>(token ?? "");
      return payload.kind === kind ? payload : null;
    } catch {
      return null;
    }
  };

  app.get("/", { preHandler: [signedIn], schema: doc("The Strava connection of the signed-in person") }, async (request) => view(request));

  app.put(
    "/",
    { preHandler: [signedIn], schema: { ...doc("Turn sending finished workouts to Strava on or off"), body: z.object({ enabled: z.boolean() }) } },
    async (request) => {
      await getDb().update(userStrava).set({ enabled: request.body.enabled }).where(eq(userStrava.userId, request.auth.userId));
      return view(request);
    }
  );

  app.delete("/", { preHandler: [signedIn], schema: doc("Disconnect Strava") }, async (request) => {
    await disconnectStrava(request.auth.userId);
    return view(request);
  });

  app.put(
    "/keys",
    {
      preHandler: [signedIn, limit("strava-keys", 30, 10)],
      schema: {
        ...doc("Administrators: the server's Strava application. The secret is never returned."),
        body: z.union([
          z.object({ clear: z.literal(true) }),
          z.object({ client_id: z.string().trim().regex(/^\d{1,20}$/, "The client ID is a number."), client_secret: z.string().trim().min(10).max(200) }),
        ]),
      },
    },
    async (request, reply) => {
      if (!(await requireAdmin(request, reply, "the Strava keys"))) return reply;
      const b = request.body;
      await saveStravaKeys("clear" in b ? null : { clientId: b.client_id, clientSecret: b.client_secret });
      return view(request);
    }
  );

  app.post(
    "/start",
    { preHandler: [signedIn], schema: { ...doc("Get the address that starts connecting Strava"), body: z.object({ platform: PlatformSchema }) } },
    async (request) => {
      const link = app.jwt.sign({ kind: "strava_start", uid: request.auth.userId }, { expiresIn: "5m" });
      return { path: `${PATH}/start?${new URLSearchParams({ platform: request.body.platform, link })}` };
    }
  );

  app.get(
    "/start",
    { schema: { tags: ["Settings"], summary: "Sends the browser on to Strava", querystring: z.object({ platform: PlatformSchema, link: z.string().max(2000) }) } },
    async (request, reply) => {
      const { platform, link } = request.query;
      const base = resolvePublicBaseUrl(request);
      const fail = (message: string) => reply.redirect(buildAuthRedirect(platform, base, new URLSearchParams({ strava_error: message })));
      const ticket = readTicket<{ uid: string }>(link, "strava_start");
      if (!ticket) return fail("That took too long. Please try connecting Strava again.");
      const keys = await stravaKeys();
      if (!keys) return fail("Strava is not set up on this server.");
      const nonce = crypto.randomBytes(24).toString("base64url");
      const state = app.jwt.sign({ kind: "strava_state", nonce, platform, uid: ticket.uid, base }, { expiresIn: "10m" });
      reply.setCookie(COOKIE, nonce, { path: PATH, httpOnly: true, sameSite: "lax", secure: base.startsWith("https:"), maxAge: 600 });
      return reply.redirect(stravaAuthorizeUrl(keys.clientId, `${base}${PATH}/callback`, state));
    }
  );

  app.get(
    "/callback",
    {
      schema: {
        tags: ["Settings"],
        summary: "Strava sends people back here",
        querystring: z.object({ code: z.string().max(500).optional(), state: z.string().optional(), scope: z.string().optional(), error: z.string().optional() }),
      },
    },
    async (request, reply) => {
      const { code, scope, error } = request.query;
      const state = readTicket<{ nonce: string; platform: "web" | "android"; uid: string; base: string }>(request.query.state, "strava_state");
      const back = (params: Record<string, string>) =>
        reply.redirect(buildAuthRedirect(state?.platform ?? "web", state?.base ?? resolvePublicBaseUrl(request), new URLSearchParams(params)));
      const cookie = request.cookies?.[COOKIE];
      reply.clearCookie(COOKIE, { path: PATH });
      if (!state || cookie !== state.nonce) return back({ strava_error: "Connecting Strava took too long. Please try again." });
      if (error || !code) return back({ strava_error: "Strava was not connected." });
      if (!(scope ?? "").split(",").includes("activity:write")) {
        return back({ strava_error: "Anvil needs the permission to upload your activities. Please try again and leave it ticked." });
      }
      // Not connected yet: the app does that, signed in as the same person who started it
      return back({ strava_token: app.jwt.sign({ kind: "strava_link", uid: state.uid, code: encryptSecret(code) }, { expiresIn: "10m" }) });
    }
  );

  app.post(
    "/connect",
    {
      preHandler: [signedIn, limit("strava", 30, 10)],
      schema: { ...doc("Finish connecting Strava to the signed-in account"), body: z.object({ token: z.string().max(3000) }) },
    },
    async (request, reply) => {
      const ticket = readTicket<{ uid: string; code: string }>(request.body.token, "strava_link");
      if (!ticket || ticket.uid !== request.auth.userId) {
        return reply.code(400).send({ error: "invalid_link", message: "Please try connecting Strava again." });
      }
      try {
        await connectStrava(request.auth.userId, decryptSecret(ticket.code));
      } catch (err) {
        if (!(err instanceof StravaError)) throw err;
        return reply.code(400).send({ error: "strava_failed", message: err.message });
      }
      return view(request);
    }
  );
};
