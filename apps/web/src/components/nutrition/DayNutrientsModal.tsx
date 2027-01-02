import { MEAL_SLOTS, sumNutrients } from "@anvil/shared";
import type { DayNutrition } from "../../lib/types";
import { Modal } from "../ui/primitives";
import { NutrientList } from "./NutrientList";

/** Vitamins and minerals of everything that was logged on a day. */
export function DayNutrientsModal({ day, open, onOpenChange }: { day: DayNutrition; open: boolean; onOpenChange: (open: boolean) => void }) {
  const entries = MEAL_SLOTS.flatMap((s) => day.meals[s] ?? []);
  const known = entries.filter((e) => e.nutrients);
  return (
    <Modal open={open} onOpenChange={onOpenChange} title="More nutrients" maxWidth="max-w-sm">
      <div className="font-nutrition">
        {known.length === 0 ? (
          <p className="text-sm text-ink-muted">
            {entries.length === 0 ? "Nothing logged on this day." : "None of these foods come with vitamins or minerals."}
          </p>
        ) : (
          <>
            <NutrientList nutrients={sumNutrients(known.map((e) => e.nutrients))} />
            <p className="mt-3 text-xs text-ink-muted">
              % of what an adult needs in a day.
              {known.length < entries.length && ` Known for ${known.length} of ${entries.length} foods, so the real amounts are higher.`}
            </p>
          </>
        )}
      </div>
    </Modal>
  );
}
