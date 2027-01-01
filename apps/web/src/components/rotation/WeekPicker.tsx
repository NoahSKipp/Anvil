import { WEEKS, WEEK_INFO, type WeekKind } from "../../lib/block";
import type { TrainingBlock } from "../../lib/types";
import { cn } from "../ui/primitives";

const HEIGHT: Record<WeekKind, string> = { easy: "35%", groove: "55%", build: "78%", push: "100%" };

/** The weeks of a plan as bars: the taller, the harder. */
export function WeekBars({ weeks, current, onPick, className }: { weeks: TrainingBlock["weeks"]; current?: number; onPick?: (week: number) => void; className?: string }) {
  return (
    <div className={cn("flex items-end gap-1", className)}>
      {WEEKS[weeks].map((kind, i) => {
        const bar = <span className={cn("block w-full rounded-sm", i === current ? "bg-accent" : current !== undefined && i < current ? "bg-ink/60" : "bg-ink/20")} style={{ height: HEIGHT[kind] }} />;
        return onPick ? (
          <button key={i} type="button" aria-pressed={i === current} aria-label={`Week ${i + 1}: ${WEEK_INFO[kind].name}`} onClick={() => onPick(i)} className="flex h-full min-w-0 flex-1 items-end cursor-pointer">
            {bar}
          </button>
        ) : (
          <span key={i} className="flex h-full min-w-0 flex-1 items-end">
            {bar}
          </span>
        );
      })}
    </div>
  );
}

const LENGTHS: Array<[TrainingBlock["weeks"] | null, string]> = [[null, "None"], [4, "4 weeks"], [6, "6 weeks"], [8, "8 weeks"]];

/** Chooses a plan over several weeks, and the week to be in. */
export function WeekPicker({ weeks, onWeeks, week, onWeek }: { weeks: TrainingBlock["weeks"] | null; onWeeks: (w: TrainingBlock["weeks"] | null) => void; week?: number; onWeek?: (week: number) => void }) {
  const kinds = weeks ? WEEKS[weeks] : [];
  const shown = week !== undefined ? ([kinds[week]] as WeekKind[]) : ([...new Set(kinds)] as WeekKind[]);
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-4 gap-1 rounded-xl bg-well p-1" role="radiogroup" aria-label="Weeks">
        {LENGTHS.map(([n, label]) => (
          <button
            key={label}
            type="button"
            role="radio"
            aria-checked={weeks === n}
            onClick={() => onWeeks(n)}
            className={cn("h-10 rounded-lg text-sm font-semibold cursor-pointer", weeks === n ? "bg-primary text-on-primary" : "text-ink-soft")}
          >
            {label}
          </button>
        ))}
      </div>
      {weeks && (
        <>
          <WeekBars weeks={weeks} current={week} onPick={onWeek} className="h-14" />
          <ul className="space-y-1.5 text-sm">
            {shown.map((k) => (
              <li key={k} className="text-ink-muted">
                <span className="font-semibold text-ink">{week !== undefined ? `Week ${week + 1}: ` : ""}{WEEK_INFO[k].name}.</span> {WEEK_INFO[k].sets}. {WEEK_INFO[k].effort}.
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
