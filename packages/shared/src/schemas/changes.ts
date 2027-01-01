import { z } from "zod";

/**
 * The same fields, all optional and without their defaults. A plain partial() keeps the
 * defaults, so changing one field would reset the others to them.
 */
export function changesOf<S extends z.ZodRawShape>(schema: z.ZodObject<S>) {
  const shape: Record<string, z.ZodType> = {};
  for (const [key, field] of Object.entries(schema.shape)) {
    const bare = field instanceof z.ZodDefault ? field.unwrap() : field;
    shape[key] = (bare as z.ZodType).optional();
  }
  return z.object(shape) as unknown as ReturnType<typeof schema.partial>;
}
