import { useState } from "react";
import { addDaysIsoDate } from "@anvil/shared";
import { CalendarDays, ChevronDown } from "lucide-react";
import { useToday } from "../../lib/local-day";
import { dayName } from "../../lib/viewed-day";
import { DateField } from "../ui/DateField";
import { cn } from "../ui/primitives";

/** Which day food is added to. One quiet line that is right for today; the choice opens on a tap. */
export function DayPicker({ value, onChange }: { value: string; onChange: (date: string) => void }) {
  const today = useToday();
  const [open, setOpen] = useState(false);
  const near = [-1, 0, 1].map((n) => addDaysIsoDate(today, n));
  const pick = (date: string) => {
    onChange(date);
    setOpen(false);
  };
  const chip = (active: boolean) =>
    cn(
      "relative h-9 rounded-lg text-xs font-semibold cursor-pointer transition-colors flex items-center justify-center",
      active ? "bg-primary text-on-primary" : "text-ink-muted hover:text-ink"
    );
  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        aria-label={`Day: ${dayName(value, today)}`}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "flex h-9 items-center gap-1.5 px-1 text-sm font-semibold cursor-pointer",
          value === today ? "text-ink-muted hover:text-ink" : "text-accent-soft"
        )}
      >
        <CalendarDays className="h-4 w-4" />
        {dayName(value, today)}
        <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className="mt-1 grid grid-cols-4 gap-1 rounded-xl border border-ink/[0.06] bg-well p-1">
          {near.map((d) => (
            <button key={d} type="button" aria-pressed={d === value} onClick={() => pick(d)} className={chip(d === value)}>
              {dayName(d, today)}
            </button>
          ))}
          <span className={chip(!near.includes(value))}>
            Other day
            <DateField label="Pick another day" value={value} onChange={pick} />
          </span>
        </div>
      )}
    </div>
  );
}
