import { describe, expect, it } from "vitest";
import { cropRect, outputSize, settle, zoomAt } from "./crop";

const img = { w: 400, h: 200 };

describe("cropping a picture", () => {
  it("starts with the largest cut that fits", () => {
    expect(cropRect(img, 1, { x: 200, y: 100, zoom: 1 })).toEqual({ x: 100, y: 0, w: 200, h: 200 });
    expect(cropRect(img, 2, { x: 200, y: 100, zoom: 1 })).toEqual({ x: 0, y: 0, w: 400, h: 200 });
  });

  it("never leaves the picture", () => {
    expect(cropRect(img, 1, { x: -500, y: 900, zoom: 2 })).toEqual({ x: 0, y: 100, w: 100, h: 100 });
    expect(settle(img, 1, { x: -500, y: 900, zoom: 0.2 })).toEqual({ x: 100, y: 100, zoom: 1 });
  });

  it("keeps the point under the fingers while zooming", () => {
    const at = { x: 0.25, y: 0.5 };
    const before = cropRect(img, 1, { x: 200, y: 100, zoom: 1 });
    const after = cropRect(img, 1, zoomAt(img, 1, { x: 200, y: 100, zoom: 1 }, 2, at));
    expect(after.x + after.w * at.x).toBeCloseTo(before.x + before.w * at.x);
    expect(after.y + after.h * at.y).toBeCloseTo(before.y + before.h * at.y);
  });

  it("does not blow small pictures up", () => {
    expect(outputSize({ x: 0, y: 0, w: 100, h: 50 }, 960)).toEqual({ w: 100, h: 50 });
    expect(outputSize({ x: 0, y: 0, w: 1920, h: 960 }, 960)).toEqual({ w: 960, h: 480 });
  });
});
