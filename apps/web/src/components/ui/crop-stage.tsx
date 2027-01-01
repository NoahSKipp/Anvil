import { useRef } from "react";
import { FlipHorizontal2, RotateCw, ZoomIn, ZoomOut } from "lucide-react";
import { MAX_ZOOM, cropRect, laidOut, settle, zoomAt, type CropView, type Layout } from "../../lib/crop";
import { Button, cn } from "./primitives";

type Size = { w: number; h: number };

export const SHAPES = [
  { id: "original", label: "Original", ratio: null },
  { id: "square", label: "1:1", ratio: 1 },
  { id: "portrait", label: "4:5", ratio: 4 / 5 },
  { id: "tall", label: "9:16", ratio: 9 / 16 },
  { id: "landscape", label: "4:3", ratio: 4 / 3 },
] as const;
export type Shape = (typeof SHAPES)[number]["id"];

/** Everything chosen about the picture area of a photo or video. */
export interface Framing extends Layout {
  shape: Shape;
  view: CropView;
}

export const startFraming = (size: Size, shape: Shape = "original"): Framing => ({ shape, turns: 0, flip: false, view: { x: size.w / 2, y: size.h / 2, zoom: 1 } });

/** `size` is that of the picture before turning. */
export function framed(size: Size, f: Framing) {
  const img = laidOut(size, f);
  const aspect = SHAPES.find((s) => s.id === f.shape)!.ratio ?? img.w / img.h;
  return { img, aspect, cut: cropRect(img, aspect, f.view) };
}

/** The frame: drag, pinch or scroll to choose what is in it. Its canvas is drawn by the caller. */
export function CropStage({
  size,
  framing,
  onChange,
  canvasRef,
  label,
  round = false,
  disabled = false,
  height = 44,
  children,
}: {
  size: Size | null;
  framing: Framing;
  onChange: (change: (f: Framing) => Framing) => void;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  label: string;
  round?: boolean;
  disabled?: boolean;
  /** In percent of the screen's height */
  height?: number;
  children?: React.ReactNode;
}) {
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const { img, aspect } = framed(size ?? { w: 1, h: 1 }, framing);
  const shown = aspect >= 1 ? { w: 1080, h: Math.round(1080 / aspect) } : { w: Math.round(1080 * aspect), h: 1080 };
  const setView = (fn: (v: CropView) => CropView) => onChange((f) => ({ ...f, view: fn(f.view) }));

  const move = (e: React.PointerEvent) => {
    const before = fingers.current.get(e.pointerId);
    if (!before) return;
    const box = e.currentTarget.getBoundingClientRect();
    const now = { x: e.clientX, y: e.clientY };
    const other = [...fingers.current].find(([id]) => id !== e.pointerId)?.[1];
    fingers.current.set(e.pointerId, now);
    // With two fingers each moves the picture by half
    const share = other ? 0.5 : 1;
    const dx = ((now.x - before.x) / box.width) * share;
    const dy = ((now.y - before.y) / box.height) * share;
    setView((v) => {
      const r = cropRect(img, aspect, v);
      const next = settle(img, aspect, { ...v, x: v.x - dx * r.w, y: v.y - dy * r.h });
      if (!other) return next;
      const apart = Math.hypot(before.x - other.x, before.y - other.y);
      const ratio = apart > 0 ? Math.hypot(now.x - other.x, now.y - other.y) / apart : 1;
      return zoomAt(img, aspect, next, next.zoom * ratio, {
        x: ((now.x + other.x) / 2 - box.left) / box.width,
        y: ((now.y + other.y) / 2 - box.top) / box.height,
      });
    });
  };
  const lift = (e: React.PointerEvent) => fingers.current.delete(e.pointerId);

  return (
    <div className="flex items-center justify-center rounded-xl bg-well" style={{ height: `${height}dvh` }}>
      <div
        className={cn("relative overflow-hidden rounded-lg", !size && "invisible")}
        style={{ width: `min(100%, ${height * aspect}dvh)`, aspectRatio: aspect }}
      >
        <div
          className={cn("h-full w-full touch-none select-none", !disabled && "cursor-grab active:cursor-grabbing")}
          onPointerDown={(e) => {
            if (disabled) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            if (fingers.current.size < 2) fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          }}
          onPointerMove={move}
          onPointerUp={lift}
          onPointerCancel={lift}
          onWheel={(e) => {
            if (disabled) return;
            const box = e.currentTarget.getBoundingClientRect();
            const at = { x: (e.clientX - box.left) / box.width, y: (e.clientY - box.top) / box.height };
            const by = Math.exp(-e.deltaY / 400);
            setView((v) => zoomAt(img, aspect, v, v.zoom * by, at));
          }}
        >
          <canvas ref={canvasRef} width={shown.w} height={shown.h} role="img" aria-label={label} className="h-full w-full" />
        </div>
        {round && <div className="pointer-events-none absolute inset-0 rounded-full shadow-[0_0_0_999px_rgb(0_0_0/0.6)] ring-2 ring-white/80" />}
        {children}
      </div>
    </div>
  );
}

/** Shape, zoom, mirror and turn. */
export function CropControls({
  size,
  framing,
  onChange,
  shapes = true,
}: {
  size: Size | null;
  framing: Framing;
  onChange: (change: (f: Framing) => Framing) => void;
  shapes?: boolean;
}) {
  return (
    <div className="space-y-3">
      {shapes && (
        <div className="grid grid-cols-5 gap-1 rounded-xl border border-ink/[0.06] bg-well p-1">
          {SHAPES.map((s) => (
            <button
              key={s.id}
              type="button"
              aria-pressed={s.id === framing.shape}
              disabled={!size}
              onClick={() =>
                onChange((f) => {
                  const next = { ...f, shape: s.id };
                  const { img, aspect } = framed(size!, next);
                  return { ...next, view: settle(img, aspect, f.view) };
                })
              }
              className={cn(
                "h-9 rounded-lg text-xs font-semibold cursor-pointer transition-colors",
                s.id === framing.shape ? "bg-primary text-on-primary" : "text-ink-muted hover:text-ink"
              )}
            >
              {s.label}
            </button>
          ))}
        </div>
      )}
      <div className="flex items-center gap-3">
        <ZoomOut className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
        <input
          type="range"
          aria-label="Zoom"
          min={1}
          max={MAX_ZOOM}
          step={0.01}
          value={framing.view.zoom}
          disabled={!size}
          onChange={(e) => {
            const zoom = Number(e.target.value);
            onChange((f) => {
              const { img, aspect } = framed(size!, f);
              return { ...f, view: zoomAt(img, aspect, f.view, zoom, { x: 0.5, y: 0.5 }) };
            });
          }}
          className="h-9 min-w-0 flex-1 cursor-pointer accent-accent"
        />
        <ZoomIn className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
        <Button
          type="button"
          size="icon"
          variant="secondary"
          aria-label="Mirror"
          disabled={!size}
          onClick={() => onChange((f) => ({ ...f, flip: !f.flip, view: { ...f.view, x: laidOut(size!, f).w - f.view.x } }))}
        >
          <FlipHorizontal2 className="h-4 w-4" />
        </Button>
        <Button
          type="button"
          size="icon"
          variant="secondary"
          aria-label="Turn"
          disabled={!size}
          onClick={() =>
            onChange((f) => {
              // A mirrored picture has to turn the other way to look like it turns clockwise
              const next = { ...f, turns: (f.turns + (f.flip ? 3 : 1)) % 4 };
              const big = laidOut(size!, next);
              return { ...next, view: { x: big.w / 2, y: big.h / 2, zoom: 1 } };
            })
          }
        >
          <RotateCw className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
