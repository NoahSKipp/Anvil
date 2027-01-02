import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import type { MealItem } from "@anvil/shared";
import { apiDelete, apiPost, apiPut } from "../../lib/api";
import { amountText, kcalOf, withQuantity } from "../../lib/meal-items";
import { isMeasured } from "../../lib/portion";
import { Button, Input, Label, Modal, useToast } from "../ui/primitives";

export interface MealDraft {
  /** Missing while it is new */
  id?: string;
  name: string;
  items: MealItem[];
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Names a meal and sets what is in it, for a new one and for one that was saved before. */
export function SavedMealModal({ draft, onClose }: { draft: MealDraft | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [name, setName] = useState("");
  const [rows, setRows] = useState<{ item: MealItem; amount: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!draft) return;
    setName(draft.name);
    setConfirming(false);
    setRows(
      draft.items.map((item) => ({
        item,
        amount: String(round1(isMeasured(item.serving_unit) ? item.quantity * item.serving_size : item.quantity)),
      }))
    );
  }, [draft]);

  const current = rows.map(({ item, amount }) => {
    const n = parseFloat(amount);
    if (!(n > 0)) return item;
    return withQuantity(item, isMeasured(item.serving_unit) ? n / item.serving_size : n);
  });

  const run = async (work: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await work();
      await queryClient.invalidateQueries({ queryKey: ["saved-meals"] });
      toast(done, "success");
      onClose();
    } catch (err) {
      toast(err instanceof Error ? err.message : "That did not work", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={Boolean(draft)} onOpenChange={(o) => !o && onClose()} title={draft?.id ? "Edit meal" : "Save as meal"} maxWidth="max-w-sm">
      <form
        className="space-y-4 font-nutrition"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim() || current.length === 0) return;
          const body = { name: name.trim(), items: current };
          void run(() => (draft?.id ? apiPut(`/api/v1/meals/${draft.id}`, body) : apiPost("/api/v1/meals", body)), `Saved "${body.name}"`);
        }}
      >
        <div>
          <Label htmlFor="meal-name">Name</Label>
          <Input id="meal-name" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} placeholder="My usual breakfast" />
        </div>
        <div className="divide-y divide-ink/[0.06]">
          {rows.map(({ item, amount }, i) => (
            <div key={i} className="flex items-center gap-2 py-2">
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm text-ink">{item.name}</div>
                <div className="text-xs text-ink-muted tabular-nums">{kcalOf([current[i]])} kcal</div>
              </div>
              <Input
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                aria-label={`Amount of ${item.name}`}
                value={amount}
                onChange={(e) => setRows((prev) => prev.map((r, n) => (n === i ? { ...r, amount: e.target.value } : r)))}
                className="w-20 px-2 text-right font-mono"
              />
              <span className="w-7 truncate text-xs text-ink-muted" title={amountText({ ...item, quantity: 1 })}>
                {isMeasured(item.serving_unit) ? item.serving_unit : "×"}
              </span>
              <button
                type="button"
                aria-label={`Remove ${item.name}`}
                onClick={() => setRows((prev) => prev.filter((_, n) => n !== i))}
                className="flex h-10 w-8 items-center justify-center text-ink-muted hover:text-danger cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between text-sm">
          <span className="text-ink-muted">Together</span>
          <span className="font-semibold text-ink tabular-nums">{kcalOf(current)} kcal</span>
        </div>
        <Button type="submit" className="w-full" disabled={busy || !name.trim() || rows.length === 0}>
          Save meal
        </Button>
        {draft?.id && (
          <Button
            type="button"
            variant={confirming ? "danger" : "ghost"}
            className="w-full"
            disabled={busy}
            onClick={() => (confirming ? void run(() => apiDelete(`/api/v1/meals/${draft.id}`), "Meal deleted") : setConfirming(true))}
          >
            {confirming ? "Tap again to delete" : "Delete meal"}
          </Button>
        )}
      </form>
    </Modal>
  );
}
