import { addDaysIsoDate } from "@anvil/shared";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useToday } from "../../lib/local-day";
import { dayName, setViewedDay } from "../../lib/viewed-day";
import { DateField } from "../ui/DateField";

const ARROW = "flex h-11 w-9 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:text-ink hover:bg-ink/[0.06] cursor-pointer disabled:opacity-30";

/** The day on Home: a day back or forward, or any day by tapping the date. */
export function DayBar({ day, canPlan }: { day: string; canPlan: boolean }) {
  const today = useToday();
  const go = (n: number) => setViewedDay(addDaysIsoDate(day, n));
  const date = new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  const name = dayName(day, today);
  return (
    <div className="-ml-2.5 flex shrink-0 items-center">
      <button type="button" aria-label="Day before" onClick={() => go(-1)} className={ARROW}>
        <ChevronLeft className="h-4 w-4" />
      </button>
      <span className="relative px-0.5 text-sm font-semibold text-ink tabular-nums">
        {day !== today && ["Yesterday", "Tomorrow"].includes(name) ? name : date}
        <DateField label="Pick a day" value={day} onChange={(d) => setViewedDay(!canPlan && d > today ? today : d)} />
      </span>
      <button type="button" aria-label="Day after" disabled={!canPlan && day >= today} onClick={() => go(1)} className={ARROW}>
        <ChevronRight className="h-4 w-4" />
      </button>
    </div>
  );
}
