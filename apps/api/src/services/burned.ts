import { and, desc, eq, isNotNull, lte } from "drizzle-orm";
import { restingKcalPerDay } from "@anvil/shared";
import { getDb } from "../db/client.js";
import { bodyMetrics, healthConnectDaily, users } from "../db/schema.js";
import { startOfDay } from "./local-day.js";

type Day = Pick<typeof healthConnectDaily.$inferSelect, "recordedDate" | "activeCaloriesKcal" | "totalCaloriesKcal" | "syncedAt">;

const DAY_MS = 86_400_000;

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
    const [weighed] = await db
      .select({ kg: bodyMetrics.weightKg })
      .from(bodyMetrics)
      .where(and(eq(bodyMetrics.userId, userId), isNotNull(bodyMetrics.weightKg), lte(bodyMetrics.recordedDate, day.recordedDate)))
      .orderBy(desc(bodyMetrics.recordedDate), desc(bodyMetrics.recordedAt))
      .limit(1);
    const resting = restingKcalPerDay({ ...user.profile, weight_kg: weighed?.kg ?? user.profile.weight_kg });
    const passed = (day.syncedAt.getTime() - startOfDay(day.recordedDate, user.zone).getTime()) / DAY_MS;
    const kcal = Math.round((day.totalCaloriesKcal - resting * Math.min(1, Math.max(0, passed))) / 10) * 10;
    if (kcal > 2 * out.get(day.recordedDate)!.kcal) out.set(day.recordedDate, { kcal, estimated: true });
  }
  return out;
}
