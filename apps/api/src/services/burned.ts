import { and, desc, eq, isNotNull, lte } from "drizzle-orm";
import { expectedKcalPerDay, goalAdjustment, restingKcalPerDay } from "@anvil/shared";
import { getDb } from "../db/client.js";
import { bodyMetrics, healthConnectDaily, users } from "../db/schema.js";
import { startOfDay } from "./local-day.js";

type Day = Pick<typeof healthConnectDaily.$inferSelect, "recordedDate" | "activeCaloriesKcal" | "totalCaloriesKcal" | "syncedAt">;

const DAY_MS = 86_400_000;

async function weightOn(userId: string, date: string, otherwise: number): Promise<number> {
  const [weighed] = await getDb()
    .select({ kg: bodyMetrics.weightKg })
    .from(bodyMetrics)
    .where(and(eq(bodyMetrics.userId, userId), isNotNull(bodyMetrics.weightKg), lte(bodyMetrics.recordedDate, date)))
    .orderBy(desc(bodyMetrics.recordedDate), desc(bodyMetrics.recordedAt))
    .limit(1);
  return weighed?.kg ?? otherwise;
}

/** How much of the day was over when it was synced, 0 to 1. */
const passedAtSync = (day: Day, zone: string) =>
  Math.min(1, Math.max(0, (day.syncedAt.getTime() - startOfDay(day.recordedDate, zone).getTime()) / DAY_MS));

/**
 * What the day burned beyond what the goal counts on. The goal calculator's details say how much that is,
 * so without them there is nothing to compare with.
 */
export async function goalChange(
  userId: string,
  day: Day,
  dayType: "training" | "rest" | "default",
  active: number,
  profile: NonNullable<typeof users.$inferSelect["nutritionProfile"]>,
  zone: string,
  lower: boolean
): Promise<number> {
  if (day.totalCaloriesKcal <= 0 && active <= 0) return 0;
  const body = { ...profile, weight_kg: await weightOn(userId, day.recordedDate, profile.weight_kg) };
  const resting = restingKcalPerDay(body);
  const passed = passedAtSync(day, zone);
  return goalAdjustment({
    // Some phones send no total, or one that only covers workouts
    burned: Math.max(day.totalCaloriesKcal, resting * passed + active),
    resting,
    expected: expectedKcalPerDay(body, dayType),
    hours: passed * 24,
    lower,
  });
}

/**
 * Active calories of each day. Some watches (Pixel Watch, Fitbit) only send everything burned: then
 * it is that, less what the body burns at rest up to the moment of the sync. The same goes for days
 * where only a workout came with active calories and the rest of the day is missing.
 */
export async function activeCalories(userId: string, days: Day[]): Promise<Map<string, { kcal: number; estimated: boolean }>> {
  const out = new Map(days.map((d) => [d.recordedDate, { kcal: Math.max(0, Math.round(d.activeCaloriesKcal)), estimated: false }]));
  const open = days.filter((d) => d.totalCaloriesKcal > 2 * out.get(d.recordedDate)!.kcal);
  if (open.length === 0) return out;

  const db = getDb();
  const [user] = await db
    .select({ profile: users.nutritionProfile, zone: users.timezone })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!user?.profile) return out;

  for (const day of open) {
    const resting = restingKcalPerDay({ ...user.profile, weight_kg: await weightOn(userId, day.recordedDate, user.profile.weight_kg) });
    const kcal = Math.round((day.totalCaloriesKcal - resting * passedAtSync(day, user.zone)) / 10) * 10;
    if (kcal > 2 * out.get(day.recordedDate)!.kcal) out.set(day.recordedDate, { kcal, estimated: true });
  }
  return out;
}
