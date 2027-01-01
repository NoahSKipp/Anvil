import { useEffect, useRef, useState } from "react";
import { cutTransform, outputSize } from "../../lib/crop";
import { CropControls, CropStage, framed, startFraming, type Framing } from "./crop-stage";
import { Button, Modal, useToast } from "./primitives";

/** Large enough for every use, small enough for the memory of old phones. */
const WORK_SIZE = 2400;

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

const sizeOf = (c: HTMLCanvasElement) => ({ w: c.width, h: c.height });

function paint(target: HTMLCanvasElement, source: HTMLCanvasElement, framing: Framing) {
  const ctx = target.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.setTransform(...cutTransform(sizeOf(source), framing, framed(sizeOf(source), framing).cut, sizeOf(target)));
  ctx.drawImage(source, 0, 0);
}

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
  const [framing, setFraming] = useState<Framing>(() => startFraming({ w: 1, h: 1 }));
  const frame = useRef<HTMLCanvasElement>(null);
  const cancel = useRef(onCancel);
  cancel.current = onCancel;

  useEffect(() => {
    let stale = false;
    load(file).then(
      (c) => {
        if (stale) return;
        setSource(c);
        setFraming(startFraming(sizeOf(c), round ? "square" : "original"));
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
  }, [file, round, toast]);

  useEffect(() => {
    if (frame.current && source) paint(frame.current, source, framing);
  }, [source, framing]);

  const done = () => {
    if (!source) return;
    const size = outputSize(framed(sizeOf(source), framing).cut, longest);
    const canvas = document.createElement("canvas");
    canvas.width = size.w;
    canvas.height = size.h;
    paint(canvas, source, framing);
    onDone(canvas.toDataURL("image/jpeg", quality));
  };
  const size = source && sizeOf(source);

  return (
    <div className="space-y-4">
      <CropStage size={size} framing={framing} onChange={setFraming} canvasRef={frame} label="Your photo as it will look" round={round} />
      <CropControls size={size} framing={framing} onChange={setFraming} shapes={!round} />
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
