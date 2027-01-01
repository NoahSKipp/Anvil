import { and, eq, ne } from "drizzle-orm";
import type { Database } from "../db/client.js";
import { exercises, routineExercises, routines, workoutExercises, workouts } from "../db/schema.js";

/** Their own copy of somebody else's custom exercise; the one they already have when it matches. */
export async function ownExercise(db: Database, userId: string, exerciseId: string): Promise<string> {
  const [ex] = await db.select().from(exercises).where(eq(exercises.id, exerciseId)).limit(1);
  if (!ex.userId || ex.userId === userId) return ex.id;
  const [mine] = await db
    .select({ id: exercises.id })
    .from(exercises)
    .where(and(eq(exercises.userId, userId), eq(exercises.name, ex.name), eq(exercises.trackingType, ex.trackingType)))
    .limit(1);
  if (mine) return mine.id;
  const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = ex;
  const [copy] = await db.insert(exercises).values({ ...rest, userId, isCustom: true }).returning({ id: exercises.id });
  return copy.id;
}

/** Before an account goes: others who copied a routine with its custom exercises keep their own copy of them. */
export async function handOverExercises(db: Database, userId: string): Promise<void> {
  const inRoutines = await db
    .select({ id: routineExercises.id, exerciseId: exercises.id, owner: routines.userId })
    .from(routineExercises)
    .innerJoin(exercises, eq(exercises.id, routineExercises.exerciseId))
    .innerJoin(routines, eq(routines.id, routineExercises.routineId))
    .where(and(eq(exercises.userId, userId), ne(routines.userId, userId)));
  for (const r of inRoutines) await db.update(routineExercises).set({ exerciseId: await ownExercise(db, r.owner, r.exerciseId) }).where(eq(routineExercises.id, r.id));
  const inWorkouts = await db
    .select({ id: workoutExercises.id, exerciseId: exercises.id, owner: workouts.userId })
    .from(workoutExercises)
    .innerJoin(exercises, eq(exercises.id, workoutExercises.exerciseId))
    .innerJoin(workouts, eq(workouts.id, workoutExercises.workoutId))
    .where(and(eq(exercises.userId, userId), ne(workouts.userId, userId)));
  for (const w of inWorkouts) await db.update(workoutExercises).set({ exerciseId: await ownExercise(db, w.owner, w.exerciseId) }).where(eq(workoutExercises.id, w.id));
}
