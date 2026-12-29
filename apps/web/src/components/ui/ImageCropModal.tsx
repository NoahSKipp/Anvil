import { useEffect, useRef, useState } from "react";
import { RotateCw, ZoomIn, ZoomOut } from "lucide-react";
import { MAX_ZOOM, cropRect, outputSize, settle, zoomAt, type CropView } from "../../lib/crop";
import { Button, Modal, cn, useToast } from "./primitives";

/** Large enough for every use, small enough for the memory of old phones. */
const WORK_SIZE = 2400;
const SHAPES = [
  { id: "original", label: "Original", ratio: null },
  { id: "square", label: "Square", ratio: 1 },
  { id: "portrait", label: "Portrait", ratio: 4 / 5 },
  { id: "landscape", label: "Landscape", ratio: 4 / 3 },
] as const;
type Shape = (typeof SHAPES)[number]["id"];

async function load(file: File): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("This picture can't be opened. Try a JPG or PNG."));
      el.src = url;
    });
    const scale = Math.min(1, WORK_SIZE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function turned(source: HTMLCanvasElement): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = source.height;
  canvas.height = source.width;
  const ctx = canvas.getContext("2d")!;
  ctx.translate(canvas.width, 0);
  ctx.rotate(Math.PI / 2);
  ctx.drawImage(source, 0, 0);
  return canvas;
}

const middle = (c: HTMLCanvasElement): CropView => ({ x: c.width / 2, y: c.height / 2, zoom: 1 });

/** Drag, pinch, zoom and turn a picture before it is used. Open while `file` is set. */
export function ImageCropModal({
  file,
  round = false,
  longest,
  quality = 0.82,
  onCancel,
  onDone,
}: {
  file: File | null;
  /** For profile pictures: always square, shown as the circle it becomes */
  round?: boolean;
  /** Longest side of the result in pixels */
  longest: number;
  quality?: number;
  onCancel: () => void;
  onDone: (dataUrl: string) => void;
}) {
  return (
    <Modal open={file !== null} onOpenChange={(o) => !o && onCancel()} title={round ? "Profile photo" : "Adjust photo"} maxWidth="max-w-md">
      {file && <Cropper file={file} round={round} longest={longest} quality={quality} onCancel={onCancel} onDone={onDone} />}
    </Modal>
  );
}

function Cropper({
  file,
  round,
  longest,
  quality,
  onCancel,
  onDone,
}: {
  file: File;
  round: boolean;
  longest: number;
  quality: number;
  onCancel: () => void;
  onDone: (dataUrl: string) => void;
}) {
  const { toast } = useToast();
  const [source, setSource] = useState<HTMLCanvasElement | null>(null);
  const [view, setView] = useState<CropView>({ x: 0, y: 0, zoom: 1 });
  const [shape, setShape] = useState<Shape>(round ? "square" : "original");
  const frame = useRef<HTMLCanvasElement>(null);
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const cancel = useRef(onCancel);
  cancel.current = onCancel;

  useEffect(() => {
    let stale = false;
    load(file).then(
      (c) => {
        if (stale) return;
        setSource(c);
        setView(middle(c));
      },
      (err: Error) => {
        if (stale) return;
        toast(err.message, "error");
        cancel.current();
      }
    );
    return () => {
      stale = true;
    };
  }, [file, toast]);

  const img = { w: source?.width ?? 1, h: source?.height ?? 1 };
  const aspect = SHAPES.find((s) => s.id === shape)!.ratio ?? img.w / img.h;
  const shown = aspect >= 1 ? { w: 1080, h: Math.round(1080 / aspect) } : { w: Math.round(1080 * aspect), h: 1080 };

  useEffect(() => {
    const ctx = frame.current?.getContext("2d");
    if (!ctx || !source) return;
    const r = cropRect({ w: source.width, h: source.height }, aspect, view);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(source, r.x, r.y, r.w, r.h, 0, 0, ctx.canvas.width, ctx.canvas.height);
  }, [source, view, aspect, shown.w, shown.h]);

  const zoomTo = (zoom: number, at = { x: 0.5, y: 0.5 }) => setView((v) => zoomAt(img, aspect, v, zoom, at));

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

  const done = () => {
    if (!source) return;
    const r = cropRect(img, aspect, view);
    const size = outputSize(r, longest);
    const canvas = document.createElement("canvas");
    canvas.width = size.w;
    canvas.height = size.h;
    const ctx = canvas.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(source, r.x, r.y, r.w, r.h, 0, 0, size.w, size.h);
    onDone(canvas.toDataURL("image/jpeg", quality));
  };

  return (
    <div className="space-y-4">
      <div className="flex h-[44dvh] items-center justify-center rounded-xl bg-well">
        <div
          className={cn("relative touch-none select-none overflow-hidden rounded-lg cursor-grab active:cursor-grabbing", !source && "invisible")}
          style={{ width: `min(100%, ${44 * aspect}dvh)`, aspectRatio: aspect }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            if (fingers.current.size < 2) fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          }}
          onPointerMove={move}
          onPointerUp={lift}
          onPointerCancel={lift}
          onWheel={(e) => {
            const box = e.currentTarget.getBoundingClientRect();
            zoomTo(view.zoom * Math.exp(-e.deltaY / 400), { x: (e.clientX - box.left) / box.width, y: (e.clientY - box.top) / box.height });
          }}
        >
          <canvas ref={frame} width={shown.w} height={shown.h} role="img" aria-label="Your photo as it will look" className="h-full w-full" />
          {round && <div className="pointer-events-none absolute inset-0 rounded-full shadow-[0_0_0_999px_rgb(0_0_0/0.6)] ring-2 ring-white/80" />}
        </div>
      </div>

      {!round && (
        <div className="grid grid-cols-4 gap-1 rounded-xl border border-ink/[0.06] bg-well p-1">
          {SHAPES.map((s) => (
            <button
              key={s.id}
              type="button"
              aria-pressed={s.id === shape}
              onClick={() => {
                setShape(s.id);
                setView((v) => settle(img, s.ratio ?? img.w / img.h, v));
              }}
              className={cn(
                "h-9 rounded-lg text-xs font-semibold cursor-pointer transition-colors",
                s.id === shape ? "bg-primary text-on-primary" : "text-ink-muted hover:text-ink"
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
          value={view.zoom}
          onChange={(e) => zoomTo(Number(e.target.value))}
          className="h-9 min-w-0 flex-1 cursor-pointer accent-accent"
        />
        <ZoomIn className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={!source}
          onClick={() => {
            const next = turned(source!);
            setSource(next);
            setView(middle(next));
          }}
        >
          <RotateCw className="h-4 w-4" /> Turn
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="button" disabled={!source} onClick={done}>
          Use photo
        </Button>
      </div>
    </div>
  );
}
