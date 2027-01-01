import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Pencil } from "lucide-react";
import { isMeasured, setPortion } from "../../lib/portion";
import type { FoodItem } from "../../lib/types";
import { Button, Input, useToast } from "../ui/primitives";

/** "1 serving = 100 ml", to change into the size of one's own glass or bottle. The nutrition follows. */
export function PortionSize({ food, onChange }: { food: FoodItem; onChange: (food: FoodItem) => void }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [editing, setEditing] = useState(false);
  const [size, setSize] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => setEditing(false), [food.id, food.serving_size]);

  if (!isMeasured(food.serving_unit) || !(food.serving_size > 0)) return null;

  const save = async () => {
    const portion = parseFloat(size);
    if (!(portion > 0)) {
      toast("Enter a size above 0.", "error");
      return;
    }
    if (portion === food.serving_size) {
      setEditing(false);
      return;
    }
    setSaving(true);
    try {
      const saved = await setPortion(food, portion);
      queryClient.invalidateQueries({ queryKey: ["foods-search"] });
      queryClient.invalidateQueries({ queryKey: ["food-detail"] });
      onChange(saved);
      setEditing(false);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not save the serving size", "error");
    } finally {
      setSaving(false);
    }
  };

  if (!editing) {
    return (
      <button
        type="button"
        onClick={() => {
          setSize(String(food.serving_size));
          setEditing(true);
        }}
        className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm text-ink"
      >
        1 serving = {food.serving_size} {food.serving_unit}
        <Pencil className="h-4 w-4 text-ink-muted" aria-label="Change" />
      </button>
    );
  }
  return (
    <div className="flex items-center gap-2 text-sm text-ink">
      <span className="shrink-0">1 serving =</span>
      <Input
        type="number"
        inputMode="decimal"
        step="any"
        aria-label={`Serving size in ${food.serving_unit}`}
        autoFocus
        value={size}
        onFocus={(e) => e.target.select()}
        onChange={(e) => setSize(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          void save();
        }}
        className="min-w-0 flex-1 font-mono"
      />
      <span className="shrink-0">{food.serving_unit}</span>
      <Button size="sm" disabled={saving} onClick={() => void save()}>
        Save
      </Button>
    </div>
  );
}
