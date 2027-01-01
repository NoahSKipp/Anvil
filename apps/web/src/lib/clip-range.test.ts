import { describe, expect, it } from "vitest";
import { firstRange, moveEnd, slide } from "./clip-range";
import { cutTransform } from "./crop";

describe("cutting a video to length", () => {
  it("never keeps more than allowed", () => {
    expect(firstRange(95, 30)).toEqual({ start: 0, end: 30 });
    expect(firstRange(12, 30)).toEqual({ start: 0, end: 12 });
    expect(moveEnd({ start: 0, end: 30 }, "end", 50, 95, 30)).toEqual({ start: 20, end: 50 });
    expect(moveEnd({ start: 40, end: 70 }, "start", 10, 95, 30)).toEqual({ start: 10, end: 40 });
    for (let i = 0; i < 300; i++) {
      const r = moveEnd({ start: 20, end: 45 }, i % 2 ? "start" : "end", i - 100, 95, 30);
      expect(r.end - r.start).toBeLessThanOrEqual(30);
      expect(r.end - r.start).toBeGreaterThanOrEqual(1);
      expect(r.start).toBeGreaterThanOrEqual(0);
      expect(r.end).toBeLessThanOrEqual(95);
    }
  });
  it("keeps the length when the whole part moves", () => {
    expect(slide({ start: 10, end: 25 }, 90, 95)).toEqual({ start: 80, end: 95 });
    expect(slide({ start: 10, end: 25 }, -5, 95)).toEqual({ start: 0, end: 15 });
  });
  it("copes with a video under a second", () => {
    expect(moveEnd({ start: 0, end: 0.5 }, "start", 0.3, 0.5, 30)).toEqual({ start: 0, end: 0.5 });
  });
});

describe("turning and mirroring", () => {
  const size = { w: 400, h: 300 };
  // Where a point of the picture lands when the whole picture is shown
  const at = (turns: number, flip: boolean, x: number, y: number) => {
    const out = turns % 2 ? { w: 300, h: 400 } : size;
    const [a, b, c, d, e, f] = cutTransform(size, { turns, flip }, { x: 0, y: 0, ...out }, out);
    return [a * x + c * y + e, b * x + d * y + f];
  };
  it("puts the top left corner where it belongs", () => {
    expect(at(0, false, 0, 0)).toEqual([0, 0]);
    expect(at(1, false, 0, 0)).toEqual([300, 0]);
    expect(at(2, false, 0, 0)).toEqual([400, 300]);
    expect(at(3, false, 0, 0)).toEqual([0, 400]);
    expect(at(0, true, 0, 0)).toEqual([400, 0]);
    expect(at(1, true, 0, 0)).toEqual([0, 0]);
  });
  it("fills the canvas with the cut", () => {
    const [a, , , d, e, f] = cutTransform(size, { turns: 0, flip: false }, { x: 100, y: 50, w: 200, h: 200 }, { w: 100, h: 100 });
    expect([a, d, e, f]).toEqual([0.5, 0.5, -50, -25]);
  });
});
