import { describe, expect, it } from "vitest";
import { swipeTarget } from "./swipe-tabs";

const tabs = ["home", "nutrition", "workout", "social"] as const;

describe("swiping between pages", () => {
  it("goes to the neighbour", () => {
    expect(swipeTarget(tabs, "home", -150, 0, 360)).toBe("nutrition");
    expect(swipeTarget(tabs, "social", 150, 0, 360)).toBe("workout");
  });
  it("stays at both ends", () => {
    expect(swipeTarget(tabs, "home", 150, 1, 360)).toBeNull();
    expect(swipeTarget(tabs, "social", -150, -1, 360)).toBeNull();
  });
  it("needs a long pull or a quick flick", () => {
    expect(swipeTarget(tabs, "home", -60, -0.1, 360)).toBeNull();
    expect(swipeTarget(tabs, "home", -60, -0.8, 360)).toBe("nutrition");
    // Pulled left, but let go while moving back
    expect(swipeTarget(tabs, "home", -60, 0.8, 360)).toBeNull();
  });
});
