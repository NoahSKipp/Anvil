import type { Fast } from "./types";

const HOUR = 3_600_000;
export const FAST_GOALS = [12, 14, 16, 18, 20] as const;

/** "13 h 05 min" */
export function hoursText(ms: number): string {
  const min = Math.max(0, Math.floor(ms / 60_000));
  return `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")} min`;
}

export function fastProgress(f: Fast, now: number) {
  const start = Date.parse(f.started_at);
  const goalAt = start + f.goal_hours * HOUR;
  return {
    elapsed: Math.max(0, now - start),
    share: Math.min(1, Math.max(0, (now - start) / (goalAt - start))),
    reached: now >= goalAt,
    goalAt: new Date(goalAt),
  };
}

/** For a datetime-local input, in the time of this device. */
export function toLocalInput(d: Date): string {
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}
