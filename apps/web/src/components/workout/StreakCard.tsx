import { Flame, Snowflake } from "lucide-react";
import { breakDay, useMyBreak } from "../../lib/breaks";
import { Card, cn } from "../ui/primitives";

export interface StreakNumbers {
  current_streak_days: number;
  longest_streak_days: number;
  /** Missing on servers before 0.66 */
  current_streak_weeks?: number;
  longest_streak_weeks?: number;
  /** Today is part of a break, which holds the streak */
  streak_frozen?: boolean;
}

/** Weeks in a row with a workout, or that the streak is on ice during a break. */
export function StreakCard({ data, title, note }: { data: StreakNumbers | undefined; title: string; note: string }) {
  const mine = useMyBreak().data?.break;
  const frozen = Boolean(data?.streak_frozen);
  const weeks = data?.current_streak_weeks;
  const count = weeks ?? data?.current_streak_days ?? 0;
  const unit = weeks === undefined ? "day" : "week";
  const until = mine?.status === "active" && mine.end_date ? ` until ${breakDay(mine.end_date)}` : "";
  return (
    <Card className={cn("p-4", frozen && "bg-water/15")}>
      <div className={cn("flex items-center gap-2 text-xs font-medium", frozen ? "text-water" : "text-ink-muted")}>
        {frozen ? <Snowflake className="w-3.5 h-3.5" /> : <Flame className="w-3.5 h-3.5 text-warning" />}
        {frozen && count > 0 ? "Streak frozen" : title}
      </div>
      <div className="mt-1 flex items-baseline gap-1.5">
        <span className="font-stat text-3xl font-semibold text-ink tabular-nums">{count}</span>
        <span className="text-sm text-ink-muted">
          {unit}
          {count === 1 ? "" : "s"}
        </span>
      </div>
      <div className="text-xs text-ink-faint mt-0.5">{frozen ? `On a break${until}` : note}</div>
    </Card>
  );
}
