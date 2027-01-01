/** What the user sees in the frame: the middle of the cut in picture pixels, and how far it is zoomed in. */
export interface CropView {
  x: number;
  y: number;
  zoom: number;
}
export interface CropRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const MAX_ZOOM = 5;
const between = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));

/** The cut in picture pixels. It always lies inside the picture, so no edge ever shows. */
export function cropRect(img: { w: number; h: number }, aspect: number, view: CropView): CropRect {
  const zoom = between(view.zoom, 1, MAX_ZOOM);
  const w = Math.min(img.w, img.h * aspect) / zoom;
  const h = w / aspect;
  return { x: between(view.x - w / 2, 0, img.w - w), y: between(view.y - h / 2, 0, img.h - h), w, h };
}

/** The same view with its middle where the cut really is, so that dragging back reacts at once. */
export function settle(img: { w: number; h: number }, aspect: number, view: CropView): CropView {
  const r = cropRect(img, aspect, view);
  return { x: r.x + r.w / 2, y: r.y + r.h / 2, zoom: between(view.zoom, 1, MAX_ZOOM) };
}

/** Zooms while the point under the fingers stays there. `at` is that point in the frame, 0 to 1 each way. */
export function zoomAt(img: { w: number; h: number }, aspect: number, view: CropView, zoom: number, at: { x: number; y: number }): CropView {
  const old = cropRect(img, aspect, view);
  const px = old.x + old.w * at.x;
  const py = old.y + old.h * at.y;
  const { w, h } = cropRect(img, aspect, { ...view, zoom });
  return settle(img, aspect, { x: px + w * (0.5 - at.x), y: py + h * (0.5 - at.y), zoom });
}

/** Size of the finished picture: never larger than the cut itself. */
export function outputSize(rect: CropRect, longest: number): { w: number; h: number } {
  const scale = Math.min(1, longest / Math.max(rect.w, rect.h));
  return { w: Math.max(1, Math.round(rect.w * scale)), h: Math.max(1, Math.round(rect.h * scale)) };
}

/** How a picture is laid out before it is cut: quarter turns clockwise, then mirrored. */
export interface Layout {
  turns: number;
  flip: boolean;
}

/** Size after turning. */
export const laidOut = (size: { w: number; h: number }, { turns }: Layout) => (turns % 2 ? { w: size.h, h: size.w } : size);

/** Canvas transform that puts the cut of the laid-out picture over the whole canvas. `size` is the picture before turning. */
export function cutTransform(
  size: { w: number; h: number },
  layout: Layout,
  cut: CropRect,
  out: { w: number; h: number }
): [number, number, number, number, number, number] {
  const big = laidOut(size, layout);
  // Where the picture's own x and y axes and its corner end up
  const [a, b, c, d, e, f] = [
    [1, 0, 0, 1, 0, 0],
    [0, 1, -1, 0, size.h, 0],
    [-1, 0, 0, -1, size.w, size.h],
    [0, -1, 1, 0, 0, size.w],
  ][((layout.turns % 4) + 4) % 4];
  const sx = out.w / cut.w;
  const sy = out.h / cut.h;
  const m = layout.flip ? { a: -a, c: -c, e: big.w - e } : { a, c, e };
  return [m.a * sx, b * sy, m.c * sx, d * sy, (m.e - cut.x) * sx, (f - cut.y) * sy];
}
