export interface RepRecord {
  reps: number;
  weight_kg: number;
  /** YYYY-MM-DD */
  date: string;
}

/** Records with a mark on those that a heavier set with more reps has already passed. */
export function withPassed(records: RepRecord[]): Array<RepRecord & { passed: boolean }> {
  return records.map((r) => ({ ...r, passed: records.some((o) => o.reps > r.reps && o.weight_kg > r.weight_kg) }));
}

/** The weight to beat for a set of so many reps: the most ever lifted for that many or more. */
export function weightToBeat(records: RepRecord[] | undefined, reps: number | null): RepRecord | null {
  if (!reps) return null;
  return (records ?? []).filter((r) => r.reps >= reps).reduce<RepRecord | null>((best, r) => (!best || r.weight_kg > best.weight_kg ? r : best), null);
}
