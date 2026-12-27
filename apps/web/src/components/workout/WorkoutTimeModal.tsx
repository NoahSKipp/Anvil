import { useEffect, useState } from "react";
import { Button, Modal } from "../ui/primitives";

const MAX_MINUTES = 23 * 60 + 59;

/** Sets how long a workout took, for when it was started late or finished late. */
export function WorkoutTimeModal({
  seconds,
  note,
  onSave,
  onClose,
}: {
  /** The time so far; null while closed */
  seconds: number | null;
  note: string;
  onSave: (seconds: number) => void;
  onClose: () => void;
}) {
  const open = seconds !== null;
  const [hours, setHours] = useState("0");
  const [minutes, setMinutes] = useState("0");
  const fill = (total: number) => {
    const m = Math.min(MAX_MINUTES, Math.max(0, total));
    setHours(String(Math.floor(m / 60)));
    setMinutes(String(m % 60));
  };
  useEffect(() => {
    if (open) fill(Math.floor(seconds / 60));
    // Only on opening: the clock runs on underneath
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const total = Math.min(MAX_MINUTES, (parseInt(hours, 10) || 0) * 60 + (parseInt(minutes, 10) || 0));
  const field = (label: string, value: string, set: (v: string) => void) => (
    <label className="text-center text-xs text-ink-muted">
      <input
        type="number"
        inputMode="numeric"
        min={0}
        value={value}
        onFocus={(e) => e.target.select()}
        onChange={(e) => set(e.target.value.replace(/\D/g, "").slice(0, 3))}
        className="mb-1 h-16 w-full rounded-xl bg-well text-center font-stat text-4xl font-bold text-ink focus:outline-none focus:ring-1 focus:ring-ink/40"
      />
      {label}
    </label>
  );

  return (
    <Modal open={open} onOpenChange={(o) => !o && onClose()} title="Workout time" maxWidth="max-w-sm">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          onSave(Math.max(1, total) * 60);
          onClose();
        }}
      >
        <div className="grid grid-cols-2 gap-3">
          {field("hours", hours, setHours)}
          {field("minutes", minutes, setMinutes)}
        </div>
        <div className="grid grid-cols-4 gap-2">
          {[-15, -5, 5, 15].map((step) => (
            <Button key={step} type="button" size="sm" variant="secondary" onClick={() => fill(total + step)}>
              {step > 0 ? `+${step}` : `−${-step}`} min
            </Button>
          ))}
        </div>
        <p className="text-sm text-ink-muted">{note}</p>
        <Button type="submit" className="w-full">
          Save time
        </Button>
      </form>
    </Modal>
  );
}
