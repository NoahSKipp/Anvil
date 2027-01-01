import { KIT, KIT_PRESETS, type Wish } from "./plans";

export const WISH_KEY = "anvil_plan_wish";

export const GOALS = [["muscle", "build muscle"], ["strength", "get stronger"], ["fit", "stay fit"]] as const;
export const LEVELS = [[0, "I'm just starting"], [1, "I know the basics"], [2, "I've lifted for years"]] as const;

/** What was last asked for in the plan finder; a full gym until then. */
export function loadWish(): Wish {
  const wish: Wish = { days: 3, goal: "muscle", level: 0, kit: KIT_PRESETS[0].kit };
  try {
    const s = JSON.parse(localStorage.getItem(WISH_KEY) ?? "null") as Partial<Wish> | null;
    if (s && Number(s.days) >= 2 && Number(s.days) <= 6) wish.days = Number(s.days);
    if (GOALS.some(([id]) => id === s?.goal)) wish.goal = s!.goal!;
    if (LEVELS.some(([id]) => id === s?.level)) wish.level = s!.level!;
    if (Array.isArray(s?.kit)) wish.kit = KIT.map((k) => k.id).filter((id) => s.kit!.includes(id));
  } catch {
    // start with the usual answers
  }
  return wish;
}
