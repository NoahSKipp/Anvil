import { useEffect } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useBackHandler } from "../../lib/back-navigation";
import { haptic } from "../../lib/haptics";
import { streakText, type WorkoutStreak } from "../../lib/streak";
import { Button, cn } from "../ui/primitives";

const ANVIL =
  "M192,178H382C387,178 390,181 390,186V202H178L187,183C188,180 189.5,178 192,178ZM178 212H390V236C390 241 387 244 382 246L346 254C336 256 330 264 332 274C335 292 346 310 368 320C372 322 374 326 374 330V342C374 345 371 348 368 348H306C303 348 301 346 300 343C296 330 284 321 269 321C254 321 242 330 238 343C237 346 235 348 232 348H170C167 348 164 345 164 342V330C164 326 166 322 170 320C192 310 203 292 206 274C208 262 201 255 189 253C158 249 128 241 112 232C108 229.5 109 223 114 221.5L178 212Z";

/** Where the sparks of the last blow fly to. */
const SPARKS = Array.from({ length: 18 }, (_, i) => {
  const angle = Math.PI * (1.04 + (i / 17) * 0.92);
  const far = 90 + ((i * 37) % 70);
  return { dx: `${Math.round(Math.cos(angle) * far)}px`, dy: `${Math.round(Math.sin(angle) * far)}px`, late: (i * 23) % 90 };
});

const DAYS = Array.from({ length: 7 }, (_, i) =>
  // 1 January 2024 was a Monday
  new Date(Date.UTC(2024, 0, 1 + i)).toLocaleDateString(undefined, { weekday: "narrow", timeZone: "UTC" })
);

/** After a workout: the hammer comes down, and the streak of weeks goes up. */
export function StreakScreen({ streak, onClose }: { streak: WorkoutStreak | null; onClose: () => void }) {
  const open = streak !== null;
  useBackHandler(open, () => {
    onClose();
    return true;
  });
  useEffect(() => {
    if (!open) return;
    const first = window.setTimeout(() => haptic("tap"), 420);
    const last = window.setTimeout(() => haptic("pr"), 1130);
    return () => {
      window.clearTimeout(first);
      window.clearTimeout(last);
    };
  }, [open]);

  if (!streak) return null;
  const { headline, line } = streakText(streak);
  return (
    <Dialog.Root open onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Content
          aria-describedby={undefined}
          className="anim-overlay fixed inset-0 z-[80] flex flex-col items-center overflow-hidden bg-canvas safe-pt safe-pb text-center focus:outline-none"
        >
          <div className="flex w-full max-w-sm flex-1 flex-col items-center justify-center px-6">
            <div className="streak-shake relative" aria-hidden="true">
              <svg viewBox="0 0 280 230" className="h-52 w-64 overflow-visible">
                <g className="streak-hammer">
                  <rect x="152" y="64" width="112" height="13" rx="6.5" className="fill-ink-faint" />
                  <rect x="112" y="40" width="42" height="62" rx="7" className="fill-ink" />
                </g>
                <path d={ANVIL} transform="translate(-52.4 -40.4) scale(0.8)" className="fill-accent" />
              </svg>
              {SPARKS.map((s, i) => (
                <span
                  key={i}
                  className="streak-spark absolute left-1/2 top-[45%] h-2 w-2 rounded-full bg-accent"
                  style={{ "--dx": s.dx, "--dy": s.dy, animationDelay: `${1120 + s.late}ms` } as React.CSSProperties}
                />
              ))}
            </div>

            <div className="streak-number mt-4 font-stat text-[7rem] font-bold leading-none text-ink tabular-nums">{streak.weeks}</div>
            <Dialog.Title className="streak-text mt-1 font-display text-3xl font-bold text-ink">{headline}</Dialog.Title>
            <p className="streak-text mt-2 text-base text-ink-muted">{line}</p>

            <ol className="streak-text mt-8 grid w-full grid-cols-7 gap-1.5" aria-label={`Trained on ${streak.days.length} days this week`}>
              {DAYS.map((name, i) => {
                const trained = streak.days.includes(i);
                return (
                  <li key={i} className="space-y-1.5">
                    <div
                      className={cn("h-9 rounded-md bg-raised", trained && "bg-accent", i === streak.today && trained && "streak-day")}
                    />
                    <div className={cn("text-xs", i === streak.today ? "font-bold text-ink" : "text-ink-muted")}>{name}</div>
                  </li>
                );
              })}
            </ol>
          </div>
          <div className="w-full max-w-sm px-6 pb-6">
            <Button className="h-14 w-full font-display text-xl font-bold" onClick={onClose}>
              Continue
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
