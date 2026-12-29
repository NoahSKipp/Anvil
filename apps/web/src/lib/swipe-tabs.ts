import { useEffect, useRef, type RefObject } from "react";
import { haptic } from "./haptics";

/** Phones use the outermost strip for their own "back" gesture. */
const EDGE = 28;
const LOCK = 12;

/** Page to go to after a swipe, or null to stay. Swiping left (negative dx) goes to the next page. */
export function swipeTarget<T>(tabs: readonly T[], active: T, dx: number, speed: number, width: number): T | null {
  const far = Math.abs(dx) > Math.min(120, width * 0.28);
  const flicked = Math.abs(dx) > 40 && Math.abs(speed) > 0.3 && Math.sign(speed) === Math.sign(dx);
  if (!far && !flicked) return null;
  const at = tabs.indexOf(active);
  if (at < 0) return null;
  return tabs[at + (dx < 0 ? 1 : -1)] ?? null;
}

/** These use sideways movement themselves: sliders, charts, rows that scroll sideways, text fields. */
function usesSideways(target: EventTarget | null, root: HTMLElement): boolean {
  let n = target instanceof Element ? target : null;
  if (n?.closest("input, textarea, select, .recharts-wrapper, [data-no-swipe]")) return true;
  while (n && n !== root) {
    if (n.scrollWidth > n.clientWidth && /(auto|scroll)/.test(getComputedStyle(n).overflowX)) return true;
    n = n.parentElement;
  }
  return false;
}

/** Swipe left and right on the page itself to change between the main pages. */
export function useSwipeTabs<T>(page: RefObject<HTMLElement | null>, tabs: readonly T[], active: T, onChange: (tab: T) => void, enabled: boolean) {
  const now = useRef({ tabs, active, onChange });
  now.current = { tabs, active, onChange };
  const on = enabled && tabs.includes(active);

  useEffect(() => {
    const el = page.current;
    if (!el || !on) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let start: { id: number; x: number; y: number } | null = null;
    let locked = false;
    let leaving = false;
    let shift = 0;
    let trail: { x: number; t: number }[] = [];

    const show = (x: number) => {
      shift = x;
      el.style.transform = x && !calm ? `translateX(${x}px)` : "";
    };
    const slide = (from: number, to: number, ms: number) =>
      el.animate([{ transform: `translateX(${from}px)` }, { transform: `translateX(${to}px)` }], { duration: calm ? 0 : ms, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
    const giveUp = () => {
      const from = shift;
      start = null;
      locked = false;
      show(0);
      if (from) slide(from, 0, 220);
    };

    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return giveUp();
      const t = e.touches[0];
      if (leaving || t.clientX < EDGE || t.clientX > window.innerWidth - EDGE) return;
      if (document.querySelector('[role="dialog"]') || usesSideways(e.target, el)) return;
      start = { id: t.identifier, x: t.clientX, y: t.clientY };
      trail = [{ x: t.clientX, t: e.timeStamp }];
    };
    const onMove = (e: TouchEvent) => {
      if (!start) return;
      // A card is being carried around
      if (document.documentElement.dataset.dragging) return giveUp();
      const t = e.touches[0];
      const dx = t.clientX - start.x;
      const dy = t.clientY - start.y;
      if (!locked) {
        if (Math.abs(dy) > LOCK && Math.abs(dy) * 1.5 > Math.abs(dx)) start = null;
        else if (Math.abs(dx) > LOCK && Math.abs(dx) > Math.abs(dy) * 1.5) locked = true;
        if (!locked) return;
      }
      trail = [...trail.filter((p) => e.timeStamp - p.t < 100), { x: t.clientX, t: e.timeStamp }];
      const { tabs: list, active: at } = now.current;
      const next = list[list.indexOf(at) + (dx < 0 ? 1 : -1)];
      // Nothing on that side: the page gives way only a little
      show(next === undefined ? dx * 0.15 : dx);
    };
    const onEnd = (e: TouchEvent) => {
      if (!start || !locked) {
        start = null;
        return;
      }
      const dx = e.changedTouches[0].clientX - start.x;
      const time = e.timeStamp - trail[0].t;
      const speed = time > 0 ? (e.changedTouches[0].clientX - trail[0].x) / time : 0;
      const { tabs: list, active: at } = now.current;
      const next = swipeTarget(list, at, dx, speed, el.clientWidth);
      if (next === null) return giveUp();
      start = null;
      locked = false;
      leaving = true;
      const side = Math.sign(dx);
      const from = shift;
      show(side * window.innerWidth);
      const go = () => {
        leaving = false;
        haptic("tap");
        now.current.onChange(next);
        show(0);
        slide(-side * window.innerWidth * 0.5, 0, 240);
      };
      slide(from, side * window.innerWidth, 130).finished.then(go, go);
    };

    // Up and down stays with the browser, sideways comes to us
    el.style.touchAction = "pan-y pinch-zoom";
    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchmove", onMove, { passive: true });
    el.addEventListener("touchend", onEnd, { passive: true });
    el.addEventListener("touchcancel", giveUp, { passive: true });
    return () => {
      el.style.touchAction = "";
      el.style.transform = "";
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchmove", onMove);
      el.removeEventListener("touchend", onEnd);
      el.removeEventListener("touchcancel", giveUp);
    };
  }, [page, on]);
}
