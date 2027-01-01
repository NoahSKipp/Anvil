import { and, asc, eq, isNull, ne, or } from "drizzle-orm";
import { getConfig } from "../config.js";
import { getDb } from "../db/client.js";
import { exercises, serverSettings, users, userStrava, workoutExercises, workoutPosts, workouts, workoutSets } from "../db/schema.js";
import { decryptSecret, encryptSecret } from "./crypto.js";

const STRAVA = "https://www.strava.com";
const KEY = "strava";
const LB = 2.2046226218;

/** An error whose text is meant for the person. */
export class StravaError extends Error {}

interface StoredKeys {
  clientId?: string;
  clientSecretEncrypted?: string;
}

export interface StravaKeys {
  clientId: string;
  clientSecret: string;
  fromEnv: boolean;
}

/** The server's own Strava application. Null: not set up. */
export async function stravaKeys(): Promise<StravaKeys | null> {
  const [row] = await getDb().select().from(serverSettings).where(eq(serverSettings.key, KEY)).limit(1);
  const s = (row?.value ?? {}) as StoredKeys;
  if (s.clientId && s.clientSecretEncrypted) {
    try {
      return { clientId: s.clientId, clientSecret: decryptSecret(s.clientSecretEncrypted), fromEnv: false };
    } catch {
      return null;
    }
  }
  const cfg = getConfig();
  const clientId = cfg.STRAVA_CLIENT_ID.trim();
  const clientSecret = cfg.STRAVA_CLIENT_SECRET.trim();
  return clientId && clientSecret ? { clientId, clientSecret, fromEnv: true } : null;
}

export async function saveStravaKeys(keys: { clientId: string; clientSecret: string } | null): Promise<void> {
  const db = getDb();
  if (!keys) {
    await db.delete(serverSettings).where(eq(serverSettings.key, KEY));
    return;
  }
  const value = { clientId: keys.clientId, clientSecretEncrypted: encryptSecret(keys.clientSecret) };
  await db
    .insert(serverSettings)
    .values({ key: KEY, value })
    .onConflictDoUpdate({ target: serverSettings.key, set: { value, updatedAt: new Date() } });
}

export const stravaAuthorizeUrl = (clientId: string, redirectUri: string, state: string) =>
  `${STRAVA}/oauth/authorize?${new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    approval_prompt: "auto",
    // Strava adds "read" itself; sending workouts is all that is asked for
    scope: "read,activity:write",
    state,
  })}`;

interface TokenAnswer {
  access_token: string;
  refresh_token: string;
  expires_at: number;
  athlete?: { firstname?: string | null; lastname?: string | null };
}

async function call(path: string, init: { method: "POST" | "PUT"; form: Record<string, string>; token?: string }): Promise<Response> {
  try {
    return await fetch(`${STRAVA}${path}`, {
      method: init.method,
      headers: init.token ? { Authorization: `Bearer ${init.token}` } : {},
      body: new URLSearchParams(init.form),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new StravaError("Strava could not be reached.");
  }
}

async function tokens(keys: StravaKeys, form: Record<string, string>): Promise<TokenAnswer> {
  const res = await call("/oauth/token", { method: "POST", form: { client_id: keys.clientId, client_secret: keys.clientSecret, ...form } });
  if (res.status === 403) {
    throw new StravaError("Strava doesn't let more people connect to this server yet. Its administrator can ask Strava for more.");
  }
  if (res.status === 429 || res.status >= 500) throw new StravaError("Strava is busy. Please try again later.");
  const body = (await res.json().catch(() => null)) as TokenAnswer | null;
  if (!res.ok || !body?.access_token || !body.refresh_token) {
    throw new StravaError("The connection to Strava is no longer valid. Connect it again in Settings.");
  }
  return body;
}

const stored = (t: TokenAnswer) => ({
  accessTokenEncrypted: encryptSecret(t.access_token),
  refreshTokenEncrypted: encryptSecret(t.refresh_token),
  expiresAt: new Date(t.expires_at * 1000),
});

export async function connectStrava(userId: string, code: string): Promise<void> {
  const keys = await stravaKeys();
  if (!keys) throw new StravaError("Strava is not set up on this server.");
  const t = await tokens(keys, { code, grant_type: "authorization_code" });
  const values = {
    ...stored(t),
    enabled: true,
    athleteName: [t.athlete?.firstname, t.athlete?.lastname].filter(Boolean).join(" ").slice(0, 120) || null,
  };
  await getDb().insert(userStrava).values({ userId, ...values }).onConflictDoUpdate({ target: userStrava.userId, set: values });
}

/** A token that still works for a few minutes. Strava may hand out a new refresh token each time, so one at a time. */
async function accessToken(userId: string): Promise<string> {
  const keys = await stravaKeys();
  if (!keys) throw new StravaError("Strava is not set up on this server.");
  return getDb().transaction(async (tx) => {
    const [row] = await tx.select().from(userStrava).where(eq(userStrava.userId, userId)).for("update").limit(1);
    if (!row) throw new StravaError("Connect Strava in Settings first.");
    if (row.expiresAt.getTime() > Date.now() + 5 * 60_000) return decryptSecret(row.accessTokenEncrypted);
    const t = await tokens(keys, { grant_type: "refresh_token", refresh_token: decryptSecret(row.refreshTokenEncrypted) });
    await tx.update(userStrava).set(stored(t)).where(eq(userStrava.userId, userId));
    return t.access_token;
  });
}

/** Forgets the connection here, and tells Strava when it can be reached. */
export async function disconnectStrava(userId: string): Promise<void> {
  const db = getDb();
  const [row] = await db.select({ id: userStrava.userId }).from(userStrava).where(eq(userStrava.userId, userId)).limit(1);
  if (!row) return;
  try {
    await call("/oauth/deauthorize", { method: "POST", form: {}, token: await accessToken(userId) });
  } catch {
    // The person can also remove Anvil on strava.com
  }
  await db.delete(userStrava).where(eq(userStrava.userId, userId));
}

/** Strava wants the time on the clock where it took place. */
export function wallTime(at: Date, timeZone: string): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(at)
      .map((p) => [p.type, p.value])
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}Z`;
}

type SetRow = Pick<typeof workoutSets.$inferSelect, "weightKg" | "reps" | "distanceKm" | "durationSeconds">;

export function setText(s: SetRow, unit: "kg" | "lb"): string {
  const weight = s.weightKg ? `${Math.round(s.weightKg * (unit === "lb" ? LB : 1) * 10) / 10} ${unit}` : "";
  const time = s.durationSeconds ? `${Math.floor(s.durationSeconds / 60)}:${String(s.durationSeconds % 60).padStart(2, "0")}` : "";
  const distance = s.distanceKm ? `${Math.round(s.distanceKm * 100) / 100} km` : "";
  if (s.reps) return weight ? `${weight} × ${s.reps}` : `${s.reps} reps`;
  return [weight, distance, time].filter(Boolean).join(", ");
}

/** What the workout looks like on Strava: its description, then one line per exercise. Notes stay here. */
async function activityText(workoutId: string, description: string | null, unit: "kg" | "lb"): Promise<string> {
  const rows = await getDb()
    .select({ we: workoutExercises.id, name: exercises.name, set: workoutSets })
    .from(workoutExercises)
    .innerJoin(exercises, eq(workoutExercises.exerciseId, exercises.id))
    .innerJoin(workoutSets, eq(workoutSets.workoutExerciseId, workoutExercises.id))
    .where(and(eq(workoutExercises.workoutId, workoutId), eq(workoutSets.isCompleted, true)))
    .orderBy(asc(workoutExercises.orderIndex), asc(workoutSets.setIndex));
  const lines = new Map<string, { name: string; sets: string[] }>();
  for (const r of rows) {
    const line = lines.get(r.we) ?? { name: r.name, sets: [] };
    const text = setText(r.set, unit);
    if (text) line.sets.push(text);
    lines.set(r.we, line);
  }
  const list = [...lines.values()].map((l) => (l.sets.length ? `${l.name}: ${l.sets.join(", ")}` : l.name)).join("\n");
  return [description?.trim(), list, "Logged with Anvil"].filter(Boolean).join("\n\n");
}

export type StravaResult = { status: "synced" } | { status: "failed"; error: string } | { status: "skipped"; reason: string };

/**
 * Creates the workout as an activity, or updates the one created before.
 * Unless `force` is set, private workouts stay here and nothing happens while sending is turned off.
 */
export async function sendWorkoutToStrava(userId: string, workoutId: string, opts: { force?: boolean } = {}): Promise<StravaResult> {
  const db = getDb();
  const [connection] = await db.select({ enabled: userStrava.enabled }).from(userStrava).where(eq(userStrava.userId, userId)).limit(1);
  if (!connection) return { status: "skipped", reason: "Connect Strava in Settings first." };
  if (!connection.enabled && !opts.force) return { status: "skipped", reason: "Sending to Strava is turned off." };
  const mine = and(eq(workouts.id, workoutId), eq(workouts.userId, userId));
  const [row] = await db
    .select({ w: workouts, unit: users.weightUnit, zone: users.timezone, visibility: workoutPosts.visibility })
    .from(workouts)
    .innerJoin(users, eq(users.id, workouts.userId))
    .leftJoin(workoutPosts, eq(workoutPosts.workoutId, workouts.id))
    .where(and(mine, eq(workouts.status, "completed")))
    .limit(1);
  if (!row) return { status: "skipped", reason: "Workout not found." };
  const { w } = row;
  if (row.visibility === "private" && !opts.force) return { status: "skipped", reason: "Private workouts are not sent to Strava." };
  if (!w.stravaActivityId && !opts.force && w.totalSets === 0) return { status: "skipped", reason: "There are no completed sets." };

  if (!w.stravaActivityId) {
    // Claimed first, so two requests at once don't make two activities
    const claimed = await db
      .update(workouts)
      .set({ stravaSyncStatus: "sending", stravaSyncedAt: new Date() })
      .where(
        and(
          mine,
          isNull(workouts.stravaActivityId),
          // A server that stopped halfway leaves "sending" behind
          w.stravaSyncStatus === "sending" && w.stravaSyncedAt && Date.now() - w.stravaSyncedAt.getTime() > 2 * 60_000
            ? undefined
            : or(isNull(workouts.stravaSyncStatus), ne(workouts.stravaSyncStatus, "sending"))
        )
      )
      .returning({ id: workouts.id });
    if (claimed.length === 0) return { status: "skipped", reason: "This workout is already being sent." };
  }

  const mark = (set: Partial<typeof workouts.$inferInsert>) =>
    db.update(workouts).set({ ...set, stravaSyncedAt: new Date() }).where(mine);
  try {
    const token = await accessToken(userId);
    const shown = {
      name: w.title,
      sport_type: "WeightTraining",
      description: await activityText(w.id, w.description, row.unit === "lb" ? "lb" : "kg"),
    };
    const res = w.stravaActivityId
      ? await call(`/api/v3/activities/${encodeURIComponent(w.stravaActivityId)}`, { method: "PUT", token, form: shown })
      : await call("/api/v3/activities", {
          method: "POST",
          token,
          form: {
            ...shown,
            start_date_local: wallTime(w.startTime, w.timeZone ?? row.zone ?? "UTC"),
            elapsed_time: String(Math.max(60, w.durationSeconds)),
          },
        });
    if (!res.ok) {
      // Deleted over there: sending it again makes a new one
      if (res.status === 404) await mark({ stravaActivityId: null });
      throw new StravaError(
        res.status === 401 || res.status === 403
          ? "Strava refused it. Connect Strava again in Settings."
          : res.status === 404
            ? "This activity no longer exists on Strava."
            : res.status === 409
              ? "Strava already has an activity at this time."
              : res.status === 429
                ? "Strava takes no more activities right now. Try again later."
                : `Strava did not accept the workout (${res.status}).`
      );
    }
    const id = w.stravaActivityId ?? String(((await res.json()) as { id: number | string }).id);
    await mark({ stravaActivityId: id, stravaSyncStatus: "synced", stravaSyncError: null });
    return { status: "synced" };
  } catch (err) {
    if (!(err instanceof StravaError)) console.error(`[strava] workout ${workoutId} failed:`, err instanceof Error ? err.message : err);
    const error = err instanceof StravaError ? err.message : "The workout could not be sent to Strava.";
    await mark({ stravaSyncStatus: "failed", stravaSyncError: error }).catch(() => undefined);
    return { status: "failed", error };
  }
}
