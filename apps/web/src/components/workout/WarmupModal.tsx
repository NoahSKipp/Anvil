import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import { formatWeight, toKg, type WeightUnit } from "@anvil/shared";
import type { LoadView } from "../../lib/exercise-load";
import { loadPlateSetup } from "../../lib/plate-setup";
import { defaultStep } from "../../lib/progression";
import type { WorkoutExercise } from "../../lib/types";
import { warmupSets, type WarmupLength } from "../../lib/warmup";
import { useActiveWorkoutStore } from "../../stores/active-workout-store";
import { Button, Modal, cn } from "../ui/primitives";

const KEY = "anvil_warmup_length";
const LENGTHS: Array<[WarmupLength, string]> = [["quick", "Quick"], ["normal", "Normal"], ["long", "Long"]];

const savedLength = (): WarmupLength => LENGTHS.find(([id]) => id === localStorage.getItem(KEY))?.[0] ?? "normal";

/** Lighter sets before the first heavy one, in weights that can be loaded with your own plates. */
export function WarmupModal({ ex, exIndex, unit, load, onClose }: { ex: WorkoutExercise; exIndex: number; unit: WeightUnit; load: LoadView; onClose: () => void }) {
  const setWarmups = useActiveWorkoutStore((s) => s.setWarmups);
  const [length, setLength] = useState(savedLength);
  const first = ex.sets.findIndex((s) => s.set_type !== "warmup");
  const usual = ex.sets[first]?.weight_kg ?? ex.previous_sets.find((p) => p.set_type !== "warmup" && p.weight_kg)?.weight_kg ?? null;
  const setup = loadPlateSetup(unit);
  const bar = ex.equipment === "barbell";
  const base = load.adds ? load.start : bar ? setup.bar : 0;
  const step = defaultStep(ex.equipment, unit);
  const [work, setWork] = useState(usual !== null && usual > 0 ? formatWeight(usual, unit) : 0);
  const sets = warmupSets({ work, length, unit, base, step, plates: bar ? setup.plates : null });
  const shown = (total: number) => `${load.adds ? "+" : ""}${Math.round((total - (load.adds ? load.start : 0)) * 100) / 100}`;
  const open = ex.sets.filter((s) => s.set_type === "warmup" && !s.is_completed).length;
  const btn = "flex h-14 w-12 shrink-0 items-center justify-center rounded-lg text-ink cursor-pointer active:bg-raised-hover";

  return (
    <Modal open onOpenChange={(o) => !o && onClose()} title="Warm-up sets" description={ex.exercise_name} maxWidth="max-w-sm">
      <div className="space-y-4">
        <div>
          <div className="mb-1 text-sm text-ink-muted">Working weight{load.adds ? ", with the starting weight" : ""} ({unit})</div>
          <div className="flex items-center rounded-lg bg-well">
            <button type="button" aria-label="Less weight" onClick={() => setWork((w) => Math.max(0, Math.round((w - step) * 100) / 100))} className={btn}>
              <Minus className="h-5 w-5" />
            </button>
            <input
              type="number"
              inputMode="decimal"
              step="any"
              aria-label="Working weight"
              value={work || ""}
              placeholder="0"
              onFocus={(e) => e.target.select()}
              onChange={(e) => setWork(Math.max(0, parseFloat(e.target.value) || 0))}
              className="h-14 w-full min-w-0 bg-transparent text-center font-stat text-3xl font-bold text-ink placeholder-ink-faint focus:outline-none"
            />
            <button type="button" aria-label="More weight" onClick={() => setWork((w) => Math.round((w + step) * 100) / 100)} className={btn}>
              <Plus className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-1 rounded-xl bg-well p-1" role="radiogroup" aria-label="Length of the warm-up">
          {LENGTHS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={length === id}
              onClick={() => {
                setLength(id);
                localStorage.setItem(KEY, id);
              }}
              className={cn("h-10 rounded-lg text-sm font-semibold cursor-pointer", length === id ? "bg-primary text-on-primary" : "text-ink-soft")}
            >
              {label}
            </button>
          ))}
        </div>

        {sets.length > 0 ? (
          <ol className="divide-y divide-ink/[0.06]">
            {sets.map((s, i) => (
              <li key={i} className="flex items-baseline justify-between gap-3 py-2.5">
                <span className="font-stat text-2xl font-bold text-ink">
                  {shown(s.weight)} <span className="text-base font-semibold text-ink-muted">{unit}</span>
                </span>
                <span className="text-sm text-ink-soft tabular-nums">
                  {bar && s.weight === base ? "empty bar, " : ""}
                  {s.reps} {s.reps === 1 ? "rep" : "reps"}
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-sm text-ink-muted">{work > 0 ? "This weight is light enough to start right away." : "Enter the weight of your first working set."}</p>
        )}
        {bar && !load.adds && <p className="text-xs text-ink-muted">Rounded to the bar and plates you chose in the plate calculator.</p>}

        <Button
          className="w-full"
          disabled={sets.length === 0}
          onClick={() => {
            setWarmups(exIndex, sets.map((s) => ({ weight_kg: Math.round(toKg(s.weight, unit) * 1000) / 1000, reps: s.reps })));
            onClose();
          }}
        >
          {open > 0 ? "Replace warm-up sets" : sets.length === 1 ? "Add 1 set" : `Add ${sets.length || ""} sets`}
        </Button>
      </div>
    </Modal>
  );
}
