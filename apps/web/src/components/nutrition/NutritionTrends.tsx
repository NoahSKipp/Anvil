import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, TrendingUp } from "lucide-react";
import { MEAL_SLOTS, addDaysIsoDate, saltG, type MealSlot } from "@anvil/shared";
import { apiGet } from "../../lib/api";
import { useToday } from "../../lib/local-day";
import type { NutritionSummary } from "../../lib/types";
import { dayName } from "../../lib/viewed-day";
import { Card, Modal, SegmentedTabs, cn } from "../ui/primitives";
import { NutrientList } from "./NutrientList";

const SLOT_NAMES: Record<MealSlot, string> = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner", snacks: "Snacks" };
const RANGES = [
  { id: "7", label: "7 days" },
  { id: "30", label: "30 days" },
  { id: "90", label: "90 days" },
] as const;

const useSummary = (days: number, enabled = true) => {
  const today = useToday();
  return useQuery({
    queryKey: ["nutrition", "summary", days, today],
    queryFn: () => apiGet<NutritionSummary>(`/api/v1/nutrition/summary?days=${days}`),
    enabled,
  });
};

type Trend = NutritionSummary["daily_trend"];

/** One bar per day with that day's goal as a line across it. Today stands out, as it is still going on. */
function DayBars({ trend, className, selected, onSelect }: { trend: Trend; className?: string; selected?: string; onSelect?: (date: string) => void }) {
  const today = useToday();
  const top = Math.max(1, ...trend.flatMap((d) => [d.calories_kcal, d.target_kcal ?? 0])) * 1.05;
  const gap = trend.length > 31 ? "gap-px" : trend.length > 7 ? "gap-0.5" : "gap-2";
  return (
    <div className={cn("flex items-stretch border-b border-ink/[0.12]", gap, className)}>
      {trend.map((d) => {
        const bar = (
          <>
            <span
              className={cn(
                "absolute inset-x-0 bottom-0 rounded-t-sm",
                d.date === today ? "bg-accent" : selected === d.date ? "bg-ink" : selected ? "bg-ink/30" : "bg-ink/50"
              )}
              style={{ height: `${(d.calories_kcal / top) * 100}%` }}
            />
            {d.target_kcal ? (
              <span className="absolute inset-x-0 h-0.5 bg-ink" style={{ bottom: `calc(${(d.target_kcal / top) * 100}% - 1px)` }} />
            ) : null}
          </>
        );
        return onSelect ? (
          <button
            key={d.date}
            type="button"
            aria-label={`${dayName(d.date, today)}: ${Math.round(d.calories_kcal)} kcal`}
            aria-pressed={selected === d.date}
            onClick={() => onSelect(d.date)}
            onMouseEnter={() => onSelect(d.date)}
            className="relative h-full min-w-0 flex-1 cursor-pointer"
          >
            {bar}
          </button>
        ) : (
          <span key={d.date} className="relative min-w-0 flex-1">
            {bar}
          </span>
        );
      })}
    </div>
  );
}

const kcal = (n: number) => Math.round(n).toLocaleString();

export function NutritionTrendsCard() {
  const [open, setOpen] = useState(false);
  const { data } = useSummary(7);
  if (!data || data.logged_days === 0) return null;
  return (
    <>
      <Card className="p-0">
        <button type="button" onClick={() => setOpen(true)} className="flex w-full cursor-pointer items-center gap-4 p-4 text-left">
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2 text-sm font-semibold text-ink">
              <TrendingUp className="h-4 w-4 text-ink-soft" /> Trends
            </span>
            <span className="mt-2 block font-stat text-3xl font-bold leading-none text-ink">{kcal(data.averages.calories_kcal)}</span>
            <span className="mt-1 block text-xs text-ink-muted">kcal a day this week</span>
          </span>
          <DayBars trend={data.daily_trend} className="h-16 w-32 shrink-0" />
          <ChevronRight className="h-4 w-4 shrink-0 text-ink-muted" />
        </button>
      </Card>
      <TrendsModal open={open} onOpenChange={setOpen} />
    </>
  );
}

function TrendsModal({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const today = useToday();
  const [range, setRange] = useState<(typeof RANGES)[number]["id"]>("7");
  const [picked, setPicked] = useState<string | null>(null);
  const { data } = useSummary(Number(range), open);
  const day = data?.daily_trend.find((d) => d.date === picked);
  const a = data?.averages;
  return (
    <Modal open={open} onOpenChange={onOpenChange} title="Nutrition trends" maxWidth="max-w-lg" fullScreenMobile>
      <div className="space-y-6 font-nutrition">
        <SegmentedTabs
          items={RANGES}
          value={range}
          onChange={(r) => {
            setRange(r);
            setPicked(null);
          }}
        />
        {!data || !a ? null : data.logged_days === 0 ? (
          <p className="py-10 text-center text-sm text-ink-muted">Nothing logged in this time.</p>
        ) : (
          <>
            <section>
              <div className="flex items-baseline gap-2">
                <span className="font-stat text-5xl font-bold leading-none text-ink">{kcal(day ? day.calories_kcal : a.calories_kcal)}</span>
                <span className="text-sm text-ink-muted">{day ? `kcal · ${dayName(day.date, today)}` : "kcal a day"}</span>
              </div>
              <div className="mt-1 h-5 text-xs text-ink-muted tabular-nums">
                {day ? (day.target_kcal ? `Goal ${kcal(day.target_kcal)}` : "Nothing logged") : "Average of the days you logged, without today"}
              </div>
              <DayBars trend={data.daily_trend} className="mt-3 h-40" selected={picked ?? undefined} onSelect={setPicked} />
              <div className="mt-1.5 flex justify-between text-xs text-ink-muted">
                <span>{dayName(addDaysIsoDate(today, 1 - Number(range)), today)}</span>
                <span className="flex items-center gap-1.5">
                  <span className="h-0.5 w-4 bg-ink" /> Goal
                </span>
                <span>Today</span>
              </div>
            </section>

            <section className="grid grid-cols-3 gap-2">
              {[
                [`${data.adherence.calorie_target_pct} %`, "days on your calorie goal"],
                [`${data.adherence.protein_target_pct} %`, "days with enough protein"],
                [`${data.logged_days}`, `of ${data.range_days} days logged`],
              ].map(([value, label]) => (
                <div key={label} className="rounded-xl bg-raised p-3">
                  <div className="font-stat text-2xl font-bold leading-none text-ink">{value}</div>
                  <div className="mt-1.5 text-xs leading-snug text-ink-muted">{label}</div>
                </div>
              ))}
            </section>

            <section>
              <h3 className="text-sm font-semibold text-ink">Calories by meal</h3>
              <ul className="mt-2 space-y-2">
                {MEAL_SLOTS.map((s) => (
                  <li key={s} className="flex items-center gap-3 text-sm">
                    <span className="w-20 shrink-0 text-ink-soft">{SLOT_NAMES[s]}</span>
                    <span className="h-3 flex-1">
                      <span
                        className="block h-full min-w-0.5 rounded-r-sm bg-ink/50"
                        style={{ width: `${(data.meal_distribution_pct[s] / Math.max(1, ...Object.values(data.meal_distribution_pct))) * 100}%` }}
                      />
                    </span>
                    <span className="w-10 text-right text-ink tabular-nums">{data.meal_distribution_pct[s]} %</span>
                  </li>
                ))}
              </ul>
            </section>

            <section>
              <h3 className="text-sm font-semibold text-ink">Average per day</h3>
              <ul className="mt-1 divide-y divide-ink/[0.06]">
                {(
                  [
                    ["Protein", a.protein_g],
                    ["Carbs", a.carbs_g],
                    ["Fat", a.fat_g],
                    ["Fiber", a.fiber_g],
                    ["Sugar", a.sugar_g],
                    ["Salt", saltG(a.sodium_mg)],
                  ] as const
                ).map(([label, value]) => (
                  <li key={label} className="flex justify-between py-2 text-sm">
                    <span className="text-ink-soft">{label}</span>
                    <span className="text-ink tabular-nums">{label === "Salt" ? Math.round(value * 10) / 10 : Math.round(value)} g</span>
                  </li>
                ))}
              </ul>
            </section>

            {a.nutrients && (
              <section>
                <h3 className="text-sm font-semibold text-ink">More nutrients</h3>
                <NutrientList nutrients={a.nutrients} />
                <p className="mt-2 text-xs text-ink-muted">% of what an adult needs in a day. Counts only foods that come with this information.</p>
              </section>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
