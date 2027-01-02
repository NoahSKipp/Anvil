import { useState } from "react";
import { Bookmark, ChevronUp, X } from "lucide-react";
import type { MealItem } from "@anvil/shared";
import { amountText, foodCount, itemKey, kcalOf } from "../../lib/meal-items";
import { Button, cn } from "../ui/primitives";

/** What was ticked so far, at the bottom of the food search. */
export function MealTray({
  items,
  busy,
  logLabel,
  onRemove,
  onSave,
  onLog,
}: {
  items: MealItem[];
  busy: boolean;
  logLabel: string;
  onRemove: (key: string) => void;
  onSave: () => void;
  onLog: () => void;
}) {
  const [open, setOpen] = useState(false);
  if (items.length === 0) return null;
  return (
    <div className="sticky -bottom-4 z-10 -mx-4 -mb-4 border-t border-ink/[0.1] bg-raised px-4 pb-4 pt-2 sm:-mx-5 sm:px-5">
      {open && (
        <ul className="max-h-48 divide-y divide-ink/[0.06] overflow-y-auto">
          {items.map((i) => (
            <li key={itemKey(i)} className="flex items-center gap-2 text-sm">
              <span className="min-w-0 flex-1 truncate text-ink">{i.name}</span>
              <span className="shrink-0 text-ink-muted tabular-nums">{amountText(i)}</span>
              <button
                type="button"
                aria-label={`Remove ${i.name}`}
                onClick={() => onRemove(itemKey(i))}
                className="flex h-10 w-10 cursor-pointer items-center justify-center text-ink-muted hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2 text-left"
        >
          <ChevronUp className={cn("h-4 w-4 shrink-0 text-ink-muted transition-transform", open && "rotate-180")} />
          <span className="min-w-0">
            <span className="block text-sm font-semibold text-ink">{foodCount(items.length)}</span>
            <span className="block text-xs text-ink-muted tabular-nums">{kcalOf(items).toLocaleString()} kcal</span>
          </span>
        </button>
        <Button variant="ghost" size="icon" aria-label="Save as meal" title="Save as meal" onClick={onSave}>
          <Bookmark className="h-4 w-4" />
        </Button>
        <Button disabled={busy} onClick={onLog}>
          {logLabel}
        </Button>
      </div>
    </div>
  );
}
