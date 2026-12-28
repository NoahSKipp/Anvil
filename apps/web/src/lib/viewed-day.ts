import { addDaysIsoDate, todayIsoDate } from "@anvil/shared";
import { create } from "zustand";

/** The day that Home and Nutrition show, and that the plus button adds to. Null is today, also after midnight. */
export const useViewedDay = create<{ day: string | null }>(() => ({ day: null }));

export const setViewedDay = (day: string | null) => useViewedDay.setState({ day: day === todayIsoDate() ? null : day });

/** "Today", "Yesterday", "Tomorrow" or the date. */
export function dayName(date: string, today = todayIsoDate()): string {
  if (date === today) return "Today";
  if (date === addDaysIsoDate(today, -1)) return "Yesterday";
  if (date === addDaysIsoDate(today, 1)) return "Tomorrow";
  return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    ...(date.slice(0, 4) !== today.slice(0, 4) ? { year: "numeric" as const } : {}),
  });
}

/** Goes behind "Logged to lunch"; nothing for today. */
export const dayNote = (date: string) => (date === todayIsoDate() ? "" : ` (${dayName(date)})`);
