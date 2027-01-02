import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { MEAL_SLOTS, type MealSlot } from "@anvil/shared";
import { apiGet } from "../../lib/api";
import { useToday } from "../../lib/local-day";
import { amountText, foodCount, fromEntry, kcalOf, logItems } from "../../lib/meal-items";
import type { DayNutrition, NutritionLogEntry } from "../../lib/types";
import { dayName } from "../../lib/viewed-day";
import { DateField } from "../ui/DateField";
import { Button, Label, Modal, SelectNative, cn, useToast } from "../ui/primitives";

const SLOT_NAMES: Record<MealSlot, string> = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner", snacks: "Snacks" };

export interface CopyPlan {
  from: string;
  to: string;
  /** All meals of the day when it is missing */
  slot?: MealSlot;
}

function Day({ label, value, onChange }: { label: string; value: string; onChange: (d: string) => void }) {
  const today = useToday();
  return (
    <div>
      <Label>{label}</Label>
      <span className="relative flex h-11 items-center rounded-xl bg-well px-3 text-sm font-semibold text-ink">
        {dayName(value, today)}
        <DateField label={`${label} day`} value={value} onChange={onChange} />
      </span>
    </div>
  );
}

/** Copies a whole day, one meal or single foods to another day or meal. */
export function CopyMealsModal({ plan, onClose, onCopied }: { plan: CopyPlan | null; onClose: () => void; onCopied: (day: string) => void }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const today = useToday();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [slot, setSlot] = useState<MealSlot | "all">("all");
  const [into, setInto] = useState<MealSlot | "same">("same");
  const [left, setLeft] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!plan) return;
    setFrom(plan.from);
    setTo(plan.to);
    setSlot(plan.slot ?? "all");
    setInto(plan.slot ?? "same");
    setLeft(new Set());
  }, [plan]);

  const { data } = useQuery({
    queryKey: ["nutrition", "day", from],
    queryFn: () => apiGet<{ days: DayNutrition[] }>(`/api/v1/nutrition/logs?from=${from}&to=${from}`),
    enabled: Boolean(plan && from),
  });
  const entries: NutritionLogEntry[] = MEAL_SLOTS.filter((s) => slot === "all" || s === slot).flatMap((s) => data?.days?.[0]?.meals?.[s] ?? []);
  const picked = entries.filter((e) => !left.has(e.id));

  const copy = async () => {
    setBusy(true);
    try {
      await logItems(picked.map(fromEntry), to, (_, i) => (into === "same" ? picked[i].meal_slot : into));
      await queryClient.invalidateQueries({ queryKey: ["nutrition"] });
      toast(`Copied ${foodCount(picked.length)} to ${dayName(to).replace(/^(Today|Yesterday|Tomorrow)$/, (d) => d.toLowerCase())}`, "success");
      onCopied(to);
      onClose();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not copy", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={Boolean(plan)} onOpenChange={(o) => !o && onClose()} title="Copy meals" maxWidth="max-w-sm">
      <div className="space-y-4 font-nutrition">
        <div className="grid grid-cols-2 gap-3">
          <Day label="From" value={from || today} onChange={setFrom} />
          <div>
            <Label htmlFor="copy-slot">Meal</Label>
            <SelectNative id="copy-slot" value={slot} onChange={(e) => setSlot(e.target.value as typeof slot)}>
              <option value="all">All meals</option>
              {MEAL_SLOTS.map((s) => (
                <option key={s} value={s}>
                  {SLOT_NAMES[s]}
                </option>
              ))}
            </SelectNative>
          </div>
          <Day label="To" value={to || today} onChange={setTo} />
          <div>
            <Label htmlFor="copy-into">Into</Label>
            <SelectNative id="copy-into" value={into} onChange={(e) => setInto(e.target.value as typeof into)}>
              <option value="same">Same meal</option>
              {MEAL_SLOTS.map((s) => (
                <option key={s} value={s}>
                  {SLOT_NAMES[s]}
                </option>
              ))}
            </SelectNative>
          </div>
        </div>

        <div className="max-h-[40vh] divide-y divide-ink/[0.06] overflow-y-auto">
          {entries.map((e) => {
            const on = !left.has(e.id);
            return (
              <button
                key={e.id}
                type="button"
                role="checkbox"
                aria-checked={on}
                onClick={() =>
                  setLeft((prev) => {
                    const next = new Set(prev);
                    if (on) next.add(e.id);
                    else next.delete(e.id);
                    return next;
                  })
                }
                className="flex min-h-12 w-full cursor-pointer items-center gap-3 py-2 text-left"
              >
                <span className={cn("flex h-5 w-5 shrink-0 items-center justify-center rounded-md", on ? "bg-primary text-on-primary" : "bg-raised")}>
                  {on && <Check className="h-3.5 w-3.5" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cn("block truncate text-sm", on ? "text-ink" : "text-ink-muted")}>{e.name}</span>
                  <span className="block text-xs text-ink-muted tabular-nums">
                    {slot === "all" ? `${SLOT_NAMES[e.meal_slot]} · ` : ""}
                    {amountText(e)}
                  </span>
                </span>
                <span className="text-sm text-ink-soft tabular-nums">{Math.round(e.calories_kcal)}</span>
              </button>
            );
          })}
          {data && entries.length === 0 && <p className="py-4 text-center text-sm text-ink-muted">Nothing logged there.</p>}
        </div>

        <Button className="w-full" disabled={busy || picked.length === 0} onClick={() => void copy()}>
          {picked.length === 0 ? "Copy" : `Copy ${foodCount(picked.length)} · ${kcalOf(picked)} kcal`}
        </Button>
      </div>
    </Modal>
  );
}
