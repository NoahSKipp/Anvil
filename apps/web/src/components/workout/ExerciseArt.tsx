import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Pause, Play } from "lucide-react";
import { exerciseArtFolder, exerciseArtFrames } from "../../lib/exercise-art";
import { DRAWING_GROUND, exerciseDrawing } from "../../lib/exercise-drawings";
import { cn } from "../ui/primitives";

interface ExerciseLike {
  slug?: string | null;
  name: string;
}

/** RepDB's pictures have a light backdrop of their own; match it so the image fills the card. */
const REPDB_GROUND = "#D9F1FD";
const HOLD_MS = 900;

export function hasExerciseArt(ex: ExerciseLike): boolean {
  return artOf(ex) !== null;
}

/** Our own drawing, else RepDB's picture, which has to name its source next to it. */
function artOf(ex: ExerciseLike): { frames: string[]; ground: string; credit: string | null } | null {
  const own = exerciseDrawing(ex);
  if (own) return { frames: own.frames, ground: DRAWING_GROUND, credit: null };
  const folder = exerciseArtFolder(ex);
  return folder ? { frames: exerciseArtFrames(folder), ground: REPDB_GROUND, credit: "Exercise data by RepDB (repdb.co)" } : null;
}

function Frames({ frames, active, className }: { frames: string[]; active: number; className?: string }) {
  return (
    <>
      {frames.map((src, i) => (
        <img
          key={src}
          src={src}
          alt=""
          draggable={false}
          loading="lazy"
          className={cn(
            "absolute inset-0 h-full w-full object-contain transition-opacity duration-200",
            i === active ? "opacity-100" : "opacity-0",
            className
          )}
        />
      ))}
    </>
  );
}

/** Looping start/peak picture of an exercise. */
export function ExerciseArt({
  exercise,
  className,
  controls = true,
  aside,
}: {
  exercise: ExerciseLike;
  className?: string;
  controls?: boolean;
  /** Stands to the right of the picture */
  aside?: ReactNode;
}) {
  const art = useMemo(() => artOf(exercise), [exercise.slug, exercise.name]);
  const frames = art?.frames ?? [];
  const animated = frames.length > 1;
  const reduced = typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const [playing, setPlaying] = useState(!reduced);
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (!playing || !animated) return;
    const id = setInterval(() => setStep((s) => (s + 1) % frames.length), HOLD_MS);
    return () => clearInterval(id);
  }, [playing, animated, frames.length]);

  if (!art) return null;
  return (
    <div
      className={cn(
        "relative aspect-[4/3] w-full max-w-full max-h-64 rounded-2xl border border-ink/[0.08] overflow-hidden",
        className
      )}
      style={{ backgroundColor: art.ground }}
    >
      <div className={cn("absolute inset-y-0 left-0", aside ? "right-[24%]" : "right-0")}>
        <Frames frames={frames} active={step} className={art.credit ? "pb-6" : "p-2"} />
      </div>
      {aside}
      {art.credit && <span className="absolute bottom-1.5 left-3 text-xs text-slate-500 select-none">{art.credit}</span>}
      {controls && animated && (
        <button
          type="button"
          onClick={() => setPlaying((p) => !p)}
          aria-label={playing ? "Pause demonstration" : "Play demonstration"}
          className={cn("absolute w-9 h-9 rounded-full bg-black/40 hover:bg-black/60 text-white flex items-center justify-center cursor-pointer", aside ? (art.credit ? "bottom-9 right-[25%]" : "left-3 top-3") : "top-3 right-3")}
        >
          {playing ? <Pause className="w-4 h-4 fill-ink" /> : <Play className="w-4 h-4 fill-ink ml-0.5" />}
        </button>
      )}
    </div>
  );
}

/** Small round still for lists (mid pose). */
export function ExerciseArtThumb({ exercise, className }: { exercise: ExerciseLike; className?: string }) {
  const art = artOf(exercise);
  if (!art) return null;
  const src = art.frames[art.frames.length - 1];
  return (
    <div className={cn("relative overflow-hidden rounded-full border border-ink/10", className)} style={{ backgroundColor: art.ground }}>
      <img src={src} alt="" draggable={false} loading="lazy" className={cn("absolute inset-0 h-full w-full", art.credit ? "object-cover" : "object-contain p-[6%]")} />
    </div>
  );
}
