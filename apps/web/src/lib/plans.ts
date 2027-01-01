/**
 * Ready-made training plans. A plan names movements ("squat", "row"), not exercises. Each movement
 * has a list of exercises, best first, and the plan takes the first one the user has equipment for.
 * So one plan works in a full gym, in a garage and in a hotel room.
 */
import type { Exercise } from "./types";

export const KIT = [
  { id: "barbell", label: "Barbell and plates" },
  { id: "rack", label: "Squat rack" },
  { id: "bench", label: "Bench" },
  { id: "dumbbells", label: "Dumbbells" },
  { id: "ez", label: "EZ bar" },
  { id: "kettlebells", label: "Kettlebells" },
  { id: "cables", label: "Cable station" },
  { id: "machines", label: "Weight machines" },
  { id: "smith", label: "Smith machine" },
  { id: "pullup", label: "Pull-up bar" },
  { id: "dips", label: "Dip bars" },
  { id: "bands", label: "Resistance bands" },
  { id: "cardio", label: "Cardio machines" },
] as const;
export type KitId = (typeof KIT)[number]["id"];

export const KIT_PRESETS: { id: string; label: string; phrase: string; kit: KitId[] }[] = [
  { id: "gym", label: "Full gym", phrase: "a full gym", kit: KIT.map((k) => k.id) },
  { id: "garage", label: "Barbell and rack", phrase: "a barbell and rack", kit: ["barbell", "rack", "bench", "pullup"] },
  { id: "dumbbells", label: "Dumbbells", phrase: "dumbbells", kit: ["dumbbells", "bench"] },
  { id: "none", label: "No equipment", phrase: "no equipment", kit: [] },
];
const sameKit = (a: KitId[], b: KitId[]) => a.length === b.length && a.every((k) => b.includes(k));
export const kitPhrase = (kit: KitId[]) => KIT_PRESETS.find((p) => sameKit(p.kit, kit))?.phrase ?? `my ${kit.length} kinds of equipment`.replace("1 kinds", "1 kind");

/** What an exercise needs. Anything that is not listed needs nothing. */
const NEEDS: Record<string, KitId[]> = {
  "barbell-back-squat": ["barbell", "rack"],
  "barbell-front-squat": ["barbell", "rack"],
  "smith-machine-squat": ["smith"],
  "hack-squat": ["machines"],
  "leg-press": ["machines"],
  "db-goblet-squat": ["dumbbells"],
  "goblet-squat": ["kettlebells"],
  "bulgarian-split-squat": ["dumbbells", "bench"],
  "walking-lunge": ["dumbbells"],
  "kettlebell-goblet-lunge": ["kettlebells"],
  "reverse-lunge": ["barbell", "rack"],
  "leg-extension": ["machines"],
  "conventional-deadlift": ["barbell"],
  "romanian-deadlift": ["barbell"],
  "dumbbell-romanian-deadlift": ["dumbbells"],
  "kettlebell-deadlift": ["kettlebells"],
  "kettlebell-swing": ["kettlebells"],
  "lying-leg-curl": ["machines"],
  "seated-leg-curl": ["machines"],
  "barbell-hip-thrust": ["barbell", "bench"],
  "smith-machine-hip-thrust": ["smith", "bench"],
  "dumbbell-hip-thrust": ["dumbbells", "bench"],
  "cable-glute-kickback": ["cables"],
  "hip-abduction-machine": ["machines"],
  "banded-lateral-walk": ["bands"],
  "standing-calf-raise": ["machines"],
  "seated-calf-raise": ["machines"],
  "dumbbell-calf-raise": ["dumbbells"],
  "barbell-bench-press": ["barbell", "rack", "bench"],
  "close-grip-bench-press": ["barbell", "rack", "bench"],
  "incline-barbell-bench-press": ["barbell", "rack", "bench"],
  "dumbbell-bench-press": ["dumbbells", "bench"],
  "incline-dumbbell-press": ["dumbbells", "bench"],
  "dumbbell-floor-press": ["dumbbells"],
  "machine-chest-press": ["machines"],
  "smith-machine-bench-press": ["smith", "bench"],
  "smith-machine-incline-press": ["smith", "bench"],
  "cable-crossover": ["cables"],
  "pec-deck-machine": ["machines"],
  "dumbbell-flyes": ["dumbbells", "bench"],
  "chest-dip": ["dips"],
  "bench-dips": ["bench"],
  "barbell-bent-over-row": ["barbell"],
  "pendlay-row": ["barbell"],
  "inverted-row": ["barbell", "rack"],
  "chest-supported-dumbbell-row": ["dumbbells", "bench"],
  "single-arm-dumbbell-row": ["dumbbells"],
  "seated-cable-row": ["cables"],
  "one-arm-kettlebell-row": ["kettlebells"],
  "banded-standing-row": ["bands"],
  "lat-pulldown": ["cables"],
  "close-grip-lat-pulldown": ["cables"],
  "straight-arm-cable-pulldown": ["cables"],
  "assisted-pull-up": ["machines"],
  "pull-up": ["pullup"],
  "chin-up": ["pullup"],
  "dumbbell-pullover": ["dumbbells", "bench"],
  "barbell-overhead-press": ["barbell", "rack"],
  "seated-dumbbell-shoulder-press": ["dumbbells", "bench"],
  "arnold-press": ["dumbbells"],
  "machine-shoulder-press": ["machines"],
  "one-arm-kettlebell-shoulder-press": ["kettlebells"],
  "banded-overhead-press": ["bands"],
  "dumbbell-lateral-raise": ["dumbbells"],
  "cable-lateral-raise": ["cables"],
  "face-pull": ["cables"],
  "rear-delt-fly-machine": ["machines"],
  "bent-over-rear-delt-raise": ["dumbbells"],
  "banded-pull-apart": ["bands"],
  "barbell-bicep-curl": ["barbell"],
  "ez-bar-curl": ["ez"],
  "dumbbell-bicep-curl": ["dumbbells"],
  "incline-dumbbell-curl": ["dumbbells", "bench"],
  "hammer-curl": ["dumbbells"],
  "cable-bicep-curl": ["cables"],
  "banded-standing-curl": ["bands"],
  "kettlebell-curl": ["kettlebells"],
  "tricep-rope-pushdown": ["cables"],
  "overhead-cable-tricep-extension": ["cables"],
  "single-arm-overhead-dumbbell-extension": ["dumbbells"],
  "skull-crusher": ["ez", "bench"],
  "machine-tricep-extension": ["machines"],
  "cable-crunch": ["cables"],
  "pallof-press": ["cables"],
  "hanging-knee-raise": ["pullup"],
  "hanging-leg-raise": ["pullup"],
  "rowing-machine": ["cardio"],
  "stationary-cycling": ["cardio"],
  "treadmill-run": ["cardio"],
};

/** Movements, each with its exercises in order of preference. */
export const MOVES = {
  squat: ["barbell-back-squat", "smith-machine-squat", "hack-squat", "leg-press", "db-goblet-squat", "goblet-squat", "bodyweight-squat"],
  frontSquat: ["barbell-front-squat", "hack-squat", "leg-press", "smith-machine-squat", "db-goblet-squat", "goblet-squat", "bodyweight-squat"],
  legPress: ["leg-press", "hack-squat", "smith-machine-squat", "db-goblet-squat", "goblet-squat", "barbell-front-squat", "bodyweight-squat"],
  lunge: ["walking-lunge", "kettlebell-goblet-lunge", "reverse-lunge", "bodyweight-reverse-lunge"],
  splitSquat: ["bulgarian-split-squat", "kettlebell-goblet-lunge", "reverse-lunge", "split-squat"],
  quad: ["leg-extension", "db-goblet-squat", "goblet-squat", "bodyweight-squat", "split-squat"],
  deadlift: ["conventional-deadlift", "dumbbell-romanian-deadlift", "kettlebell-deadlift", "single-leg-romanian-deadlift"],
  hinge: ["romanian-deadlift", "dumbbell-romanian-deadlift", "kettlebell-deadlift", "single-leg-romanian-deadlift"],
  legCurl: ["lying-leg-curl", "seated-leg-curl", "dumbbell-romanian-deadlift", "kettlebell-swing", "romanian-deadlift", "single-leg-glute-bridge"],
  swing: ["kettlebell-swing", "dumbbell-romanian-deadlift", "romanian-deadlift", "single-leg-glute-bridge"],
  thrust: ["barbell-hip-thrust", "smith-machine-hip-thrust", "dumbbell-hip-thrust", "single-leg-glute-bridge", "glute-bridge"],
  glute: ["hip-abduction-machine", "cable-glute-kickback", "banded-lateral-walk", "glute-bridge", "single-leg-glute-bridge"],
  kickback: ["cable-glute-kickback", "banded-lateral-walk", "single-leg-glute-bridge", "glute-bridge"],
  calf: ["standing-calf-raise", "seated-calf-raise", "dumbbell-calf-raise", "single-leg-calf-raise"],
  bench: ["barbell-bench-press", "dumbbell-bench-press", "smith-machine-bench-press", "machine-chest-press", "dumbbell-floor-press", "push-up"],
  dbBench: ["dumbbell-bench-press", "machine-chest-press", "smith-machine-bench-press", "dumbbell-floor-press", "barbell-bench-press", "push-up"],
  incline: ["incline-dumbbell-press", "incline-barbell-bench-press", "smith-machine-incline-press", "decline-push-up", "incline-push-ups"],
  fly: ["cable-crossover", "pec-deck-machine", "dumbbell-flyes", "incline-push-ups"],
  pushUp: ["push-up", "incline-push-ups", "decline-push-up"],
  dip: ["chest-dip", "close-grip-bench-press", "bench-dips", "diamond-push-up"],
  row: ["barbell-bent-over-row", "chest-supported-dumbbell-row", "single-arm-dumbbell-row", "seated-cable-row", "one-arm-kettlebell-row", "banded-standing-row", "superman"],
  cableRow: ["seated-cable-row", "chest-supported-dumbbell-row", "single-arm-dumbbell-row", "one-arm-kettlebell-row", "inverted-row", "banded-standing-row", "superman"],
  armRow: ["single-arm-dumbbell-row", "one-arm-kettlebell-row", "chest-supported-dumbbell-row", "seated-cable-row", "pendlay-row", "banded-standing-row", "superman"],
  pulldown: ["lat-pulldown", "assisted-pull-up", "chin-up", "pull-up", "dumbbell-pullover", "banded-standing-row", "one-arm-kettlebell-row", "superman"],
  pullUp: ["pull-up", "lat-pulldown", "assisted-pull-up", "dumbbell-pullover", "single-arm-dumbbell-row", "one-arm-kettlebell-row", "banded-standing-row", "superman"],
  chinUp: ["chin-up", "close-grip-lat-pulldown", "assisted-pull-up", "dumbbell-pullover", "single-arm-dumbbell-row", "one-arm-kettlebell-row", "banded-standing-row", "superman"],
  lat: ["straight-arm-cable-pulldown", "close-grip-lat-pulldown", "dumbbell-pullover"],
  press: ["barbell-overhead-press", "seated-dumbbell-shoulder-press", "machine-shoulder-press", "arnold-press", "one-arm-kettlebell-shoulder-press", "banded-overhead-press", "pike-push-ups"],
  dbPress: ["seated-dumbbell-shoulder-press", "machine-shoulder-press", "arnold-press", "one-arm-kettlebell-shoulder-press", "barbell-overhead-press", "banded-overhead-press", "pike-push-ups"],
  lateral: ["dumbbell-lateral-raise", "cable-lateral-raise"],
  rear: ["face-pull", "rear-delt-fly-machine", "bent-over-rear-delt-raise", "banded-pull-apart", "superman"],
  curl: ["ez-bar-curl", "dumbbell-bicep-curl", "barbell-bicep-curl", "cable-bicep-curl", "kettlebell-curl", "banded-standing-curl", "chin-up"],
  curl2: ["incline-dumbbell-curl", "hammer-curl", "cable-bicep-curl", "barbell-bicep-curl", "kettlebell-curl", "banded-standing-curl"],
  tri: ["tricep-rope-pushdown", "single-arm-overhead-dumbbell-extension", "machine-tricep-extension", "bench-dips", "diamond-push-up"],
  tri2: ["overhead-cable-tricep-extension", "skull-crusher", "single-arm-overhead-dumbbell-extension", "machine-tricep-extension", "bench-dips", "diamond-push-up"],
  core: ["hanging-knee-raise", "cable-crunch", "reverse-crunches", "dead-bug"],
  crunch: ["cable-crunch", "bicycle-crunch", "reverse-crunches"],
  plank: ["plank", "hollow-body-hold"],
  side: ["pallof-press", "side-plank"],
  engine: ["rowing-machine", "stationary-cycling", "treadmill-run", "jump-rope", "mountain-climbers"],
  burst: ["mountain-climbers", "burpee", "jump-rope"],
} satisfies Record<string, string[]>;
type Move = keyof typeof MOVES;

export type Goal = "muscle" | "strength" | "fit";
export type Level = 0 | 1 | 2;

interface PlanDay {
  name: string;
  /** At most five letters, for the week strip */
  short: string;
  /** "move sets x reps @ rest in seconds", with "+" before the second half of a superset */
  work: string[];
}
export interface Plan {
  id: string;
  name: string;
  split: string;
  about: string;
  level: Level;
  goals: Goal[];
  days: PlanDay[];
  /** Monday to Sunday: which day of the plan, or null for rest */
  week: (number | null)[];
  /** Made for training without equipment */
  bodyweight?: boolean;
}

const _ = null;

export const PLANS: Plan[] = [
  {
    id: "first-heat", name: "First Heat", split: "Full body", level: 0, goals: ["fit", "muscle", "strength"],
    about: "Learn the basic lifts. Every muscle gets work three times a week, and no day is long.",
    week: [0, _, 1, _, 2, _, _],
    days: [
      { name: "Day A", short: "A", work: ["squat 3x6-10 @150", "bench 3x6-10 @150", "cableRow 3x8-12 @120", "plank 3x30s @60"] },
      { name: "Day B", short: "B", work: ["hinge 3x8-10 @150", "dbPress 3x8-12 @120", "pulldown 3x8-12 @120", "core 3x10-15 @60"] },
      { name: "Day C", short: "C", work: ["legPress 3x10-12 @120", "dbBench 3x8-12 @120", "armRow 3x8-12 @90", "side 2x10-15 @60"] },
    ],
  },
  {
    id: "two-strikes", name: "Two Strikes", split: "Full body", level: 0, goals: ["fit", "muscle", "strength"],
    about: "Two full sessions for busy weeks. It covers the whole body and leaves five days free.",
    week: [0, _, _, 1, _, _, _],
    days: [
      { name: "Day A", short: "A", work: ["squat 4x6-10 @150", "bench 4x6-10 @150", "cableRow 4x8-12 @120", "legCurl 3x10-15 @90", "lateral 3x12-15 @60", "core 3x10-15 @60"] },
      { name: "Day B", short: "B", work: ["hinge 4x6-10 @150", "dbPress 3x8-12 @120", "pulldown 4x8-12 @120", "lunge 3x8-12 @120", "dbBench 3x8-12 @120", "plank 3x40s @60"] },
    ],
  },
  {
    id: "short-shift", name: "Short Shift", split: "Full body in 30 minutes", level: 0, goals: ["fit", "muscle"],
    about: "Two supersets and you're done. You move between two exercises, so there is little waiting.",
    week: [0, _, 1, _, 2, _, _],
    days: [
      { name: "Day A", short: "A", work: ["legPress 3x8-12 @90", "+dbBench 3x8-12 @90", "cableRow 3x8-12 @75", "+plank 3x30s @75"] },
      { name: "Day B", short: "B", work: ["hinge 3x8-12 @90", "+dbPress 3x8-12 @90", "pulldown 3x8-12 @75", "+core 3x10-15 @75"] },
      { name: "Day C", short: "C", work: ["lunge 3x8-12 @90", "+armRow 3x8-12 @90", "incline 3x8-12 @75", "+curl 3x10-15 @75"] },
    ],
  },
  {
    id: "three-strikes", name: "Three Strikes", split: "Push, pull, legs", level: 0, goals: ["muscle"],
    about: "The classic three-way split at a calm pace: one day to push, one to pull, one for legs.",
    week: [0, _, 1, _, 2, _, _],
    days: [
      { name: "Push", short: "Push", work: ["bench 3x6-10 @150", "dbPress 3x8-12 @120", "incline 3x8-12 @120", "lateral 3x12-15 @60", "tri 3x10-15 @60"] },
      { name: "Pull", short: "Pull", work: ["pulldown 3x8-12 @120", "cableRow 3x8-12 @120", "armRow 3x8-12 @90", "rear 3x12-15 @60", "curl 3x10-15 @60"] },
      { name: "Legs", short: "Legs", work: ["squat 3x6-10 @150", "hinge 3x8-10 @150", "lunge 3x10-12 @90", "legCurl 3x10-15 @90", "calf 3x10-15 @60", "core 3x10-15 @60"] },
    ],
  },
  {
    id: "heavy-iron", name: "Heavy Iron", split: "Full body strength", level: 1, goals: ["strength"],
    about: "Squat, bench, deadlift and press for low reps with long rests. Add weight when you reach the top of the range.",
    week: [0, _, 1, _, 2, _, _],
    days: [
      { name: "Squat day", short: "Squat", work: ["squat 5x3-5 @210", "dbBench 3x6-8 @150", "row 4x5-8 @150", "core 3x8-12 @90"] },
      { name: "Bench day", short: "Bench", work: ["bench 5x3-5 @210", "frontSquat 3x5-8 @180", "pullUp 4x5-8 @150", "tri 3x8-12 @90"] },
      { name: "Deadlift day", short: "Dead", work: ["deadlift 4x3-5 @240", "press 5x3-5 @180", "splitSquat 3x6-8 @120", "side 3x8-12 @60"] },
    ],
  },
  {
    id: "half-and-half", name: "Half and Half", split: "Upper, lower", level: 1, goals: ["muscle", "strength"],
    about: "Upper and lower body take turns. Each muscle is trained twice a week, with time to recover.",
    week: [0, 1, _, 2, 3, _, _],
    days: [
      { name: "Upper 1", short: "Upper", work: ["bench 4x6-8 @150", "row 4x6-10 @150", "dbPress 3x8-12 @120", "pulldown 3x8-12 @120", "curl 3x10-12 @60", "tri 3x10-12 @60"] },
      { name: "Lower 1", short: "Lower", work: ["squat 4x6-8 @180", "hinge 3x8-10 @150", "quad 3x10-15 @90", "calf 4x10-15 @60", "core 3x10-15 @60"] },
      { name: "Upper 2", short: "Upper", work: ["pullUp 4x6-10 @150", "incline 4x8-12 @120", "cableRow 3x8-12 @120", "lateral 4x12-15 @60", "rear 3x12-15 @60", "curl2 2x10-15 @60", "tri2 2x10-15 @60"] },
      { name: "Lower 2", short: "Lower", work: ["thrust 4x8-10 @150", "legPress 3x10-12 @120", "legCurl 4x10-15 @90", "lunge 3x10-12 @90", "calf 3x12-15 @60"] },
    ],
  },
  {
    id: "hard-and-heavy", name: "Hard and Heavy", split: "Upper, lower: strength and size", level: 2, goals: ["strength", "muscle"],
    about: "Two heavy days early in the week, two days with more reps later. For getting stronger and bigger together.",
    week: [0, 1, _, 2, 3, _, _],
    days: [
      { name: "Heavy upper", short: "Heavy", work: ["bench 4x3-5 @210", "row 4x4-6 @180", "press 3x5-7 @150", "pullUp 3x5-8 @150", "curl 3x8-10 @75"] },
      { name: "Heavy lower", short: "Heavy", work: ["squat 4x3-5 @210", "deadlift 3x3-5 @240", "legPress 3x8-10 @150", "calf 4x8-12 @75"] },
      { name: "Volume upper", short: "Size", work: ["incline 4x8-12 @120", "cableRow 4x8-12 @120", "fly 3x12-15 @75", "pulldown 3x10-12 @90", "lateral 4x12-20 @60", "tri2 3x10-15 @60", "curl2 3x10-15 @60"] },
      { name: "Volume lower", short: "Size", work: ["frontSquat 3x8-10 @150", "hinge 3x8-12 @120", "quad 3x12-15 @75", "legCurl 4x10-15 @75", "calf 4x12-20 @60", "core 3x10-15 @60"] },
    ],
  },
  {
    id: "five-day-forge", name: "Five-Day Forge", split: "Upper, lower, push, pull, legs", level: 1, goals: ["muscle"],
    about: "Starts with two broad days, then goes into detail. A good step up from four days.",
    week: [0, 1, _, 2, 3, 4, _],
    days: [
      { name: "Upper", short: "Upper", work: ["bench 4x5-8 @180", "row 4x6-8 @150", "press 3x6-10 @150", "pullUp 3x6-10 @150"] },
      { name: "Lower", short: "Lower", work: ["squat 4x5-8 @180", "hinge 3x6-10 @150", "calf 4x10-15 @60", "core 3x10-15 @60"] },
      { name: "Push", short: "Push", work: ["incline 3x8-12 @120", "dbPress 3x8-12 @120", "fly 3x12-15 @75", "lateral 4x12-15 @60", "tri 3x10-15 @60"] },
      { name: "Pull", short: "Pull", work: ["pulldown 3x8-12 @120", "cableRow 3x8-12 @120", "lat 2x12-15 @75", "rear 3x12-15 @60", "curl 3x10-12 @60", "curl2 2x10-15 @60"] },
      { name: "Legs", short: "Legs", work: ["legPress 4x10-12 @120", "splitSquat 3x8-12 @90", "legCurl 4x10-15 @75", "quad 3x12-15 @75", "calf 3x12-15 @60"] },
    ],
  },
  {
    id: "six-strikes", name: "Six Strikes", split: "Push, pull, legs, twice", level: 2, goals: ["muscle"],
    about: "Six days, every muscle twice, with a different mix of exercises the second time around.",
    week: [0, 1, 2, 3, 4, 5, _],
    days: [
      { name: "Push 1", short: "Push", work: ["bench 4x5-8 @180", "dbPress 3x8-10 @120", "fly 3x12-15 @75", "lateral 3x12-15 @60", "tri 3x10-12 @60"] },
      { name: "Pull 1", short: "Pull", work: ["row 4x5-8 @150", "pulldown 3x8-12 @120", "rear 3x12-15 @60", "curl 3x8-12 @60"] },
      { name: "Legs 1", short: "Legs", work: ["squat 4x5-8 @180", "hinge 3x8-10 @150", "quad 3x12-15 @75", "calf 4x10-15 @60"] },
      { name: "Push 2", short: "Push", work: ["press 4x5-8 @150", "incline 4x8-12 @120", "dip 3x8-12 @90", "lateral 4x12-20 @60", "tri2 3x10-15 @60"] },
      { name: "Pull 2", short: "Pull", work: ["pullUp 4x6-10 @150", "cableRow 4x8-12 @120", "lat 3x12-15 @75", "rear 3x15-20 @60", "curl2 3x10-15 @60"] },
      { name: "Legs 2", short: "Legs", work: ["legPress 4x10-12 @150", "thrust 3x8-12 @120", "legCurl 4x10-15 @75", "splitSquat 2x10-12 @90", "calf 4x12-20 @60", "core 3x10-15 @60"] },
    ],
  },
  {
    id: "opposites", name: "Opposites", split: "Chest and back, arms, legs", level: 2, goals: ["muscle"],
    about: "Opposing muscles are paired in supersets: one works while the other rests. Dense, and a great pump.",
    week: [0, 1, 2, _, 0, 1, _],
    days: [
      { name: "Chest and back", short: "Torso", work: ["bench 4x6-10 @90", "+row 4x6-10 @120", "incline 3x8-12 @75", "+pulldown 3x8-12 @90", "fly 3x12-15 @60", "+lat 3x12-15 @75"] },
      { name: "Shoulders and arms", short: "Arms", work: ["press 4x6-10 @150", "lateral 3x12-15 @45", "+rear 3x12-15 @75", "curl 3x8-12 @45", "+tri 3x8-12 @75", "curl2 2x12-15 @45", "+tri2 2x12-15 @75"] },
      { name: "Legs", short: "Legs", work: ["squat 4x6-10 @180", "hinge 4x8-10 @150", "quad 3x12-15 @45", "+legCurl 3x12-15 @90", "calf 4x12-15 @60", "core 3x10-15 @60"] },
    ],
  },
  {
    id: "one-at-a-time", name: "One at a Time", split: "One muscle group a day", level: 1, goals: ["muscle"],
    about: "Five days that each put one area first. For people who like to finish one thing properly.",
    week: [0, 1, 2, 3, 4, _, _],
    days: [
      { name: "Chest", short: "Chest", work: ["bench 4x6-8 @150", "incline 4x8-12 @120", "fly 3x12-15 @75", "pushUp 2x10-15 @60", "core 3x10-15 @60"] },
      { name: "Back", short: "Back", work: ["row 4x6-10 @150", "pulldown 4x8-12 @120", "cableRow 3x8-12 @90", "lat 3x12-15 @75"] },
      { name: "Legs", short: "Legs", work: ["squat 4x6-10 @180", "hinge 4x8-10 @150", "legPress 3x10-15 @120", "legCurl 3x10-15 @75", "calf 4x10-15 @60"] },
      { name: "Shoulders", short: "Delts", work: ["press 4x6-10 @150", "dbPress 3x8-12 @120", "lateral 4x12-15 @60", "rear 4x12-15 @60"] },
      { name: "Arms", short: "Arms", work: ["curl 4x8-12 @75", "tri 4x8-12 @75", "curl2 3x10-15 @60", "tri2 3x10-15 @60", "plank 3x40s @60"] },
    ],
  },
  {
    id: "glute-forge", name: "Glute Forge", split: "Lower body focus", level: 1, goals: ["muscle"],
    about: "Three days for glutes and legs, and one that keeps the upper body strong.",
    week: [0, 1, _, 2, _, 3, _],
    days: [
      { name: "Glutes heavy", short: "Glute", work: ["thrust 4x6-10 @150", "hinge 3x8-10 @150", "splitSquat 3x8-12 @90", "glute 3x12-20 @60"] },
      { name: "Upper", short: "Upper", work: ["dbBench 4x8-12 @120", "pulldown 3x8-12 @120", "incline 3x8-12 @90", "cableRow 3x8-12 @90", "dbPress 3x8-12 @90", "core 3x10-15 @60"] },
      { name: "Legs", short: "Legs", work: ["squat 4x6-10 @180", "legPress 3x10-12 @120", "legCurl 3x10-15 @75", "calf 3x12-15 @60"] },
      { name: "Glutes volume", short: "Glute", work: ["thrust 3x12-15 @90", "lunge 3x10-12 @90", "kickback 3x12-15 @60", "glute 3x15-20 @60"] },
    ],
  },
  {
    id: "upper-hand", name: "Upper Hand", split: "Upper body focus", level: 1, goals: ["muscle"],
    about: "Three days for chest, back, shoulders and arms. One solid leg day keeps the balance.",
    week: [0, _, 1, 2, _, 3, _],
    days: [
      { name: "Chest and back", short: "Torso", work: ["bench 4x6-8 @150", "row 4x6-10 @150", "incline 3x8-12 @120", "pulldown 3x8-12 @120"] },
      { name: "Legs", short: "Legs", work: ["squat 4x6-10 @180", "hinge 4x8-10 @150", "lunge 3x10-12 @90", "legCurl 3x10-15 @75", "calf 4x10-15 @60"] },
      { name: "Shoulders and arms", short: "Arms", work: ["press 4x6-10 @150", "lateral 4x12-15 @60", "rear 3x12-15 @60", "curl 3x8-12 @60", "tri 3x8-12 @60"] },
      { name: "Upper volume", short: "Upper", work: ["dbBench 3x8-12 @120", "cableRow 3x8-12 @120", "fly 3x12-15 @60", "lat 3x12-15 @60", "curl2 3x10-15 @60", "tri2 3x10-15 @60"] },
    ],
  },
  {
    id: "big-press", name: "Big Press", split: "Bench press focus", level: 2, goals: ["strength"],
    about: "Bench three times a week: heavy, moderate and for reps. Squats and deadlifts stay in.",
    week: [0, 1, _, 2, _, 3, _],
    days: [
      { name: "Heavy bench", short: "Heavy", work: ["bench 5x2-4 @240", "row 4x5-8 @150", "dip 3x6-10 @120", "rear 3x12-15 @60"] },
      { name: "Squat", short: "Squat", work: ["squat 4x4-6 @210", "legPress 3x8-10 @150", "legCurl 3x10-12 @90", "core 3x8-12 @60"] },
      { name: "Medium bench", short: "Bench", work: ["bench 4x5-7 @180", "pullUp 4x5-8 @150", "press 3x5-8 @150", "tri 3x8-12 @75"] },
      { name: "Deadlift and reps", short: "Dead", work: ["deadlift 3x3-5 @240", "dbBench 4x8-12 @120", "cableRow 3x8-12 @90", "tri2 3x10-15 @60"] },
    ],
  },
  {
    id: "iron-and-air", name: "Iron and Air", split: "Strength and stamina", level: 0, goals: ["fit"],
    about: "Lift first, then ten minutes that get you breathing. For being fit all round.",
    week: [0, _, 1, _, 2, _, _],
    days: [
      { name: "Day A", short: "A", work: ["squat 3x8-10 @120", "dbBench 3x8-12 @90", "cableRow 3x8-12 @90", "engine 1x10m @60"] },
      { name: "Day B", short: "B", work: ["swing 4x12-15 @75", "dbPress 3x8-12 @90", "pulldown 3x8-12 @90", "burst 4x30s @45"] },
      { name: "Day C", short: "C", work: ["lunge 3x10-12 @90", "pushUp 3x8-15 @75", "armRow 3x10-12 @75", "plank 3x40s @45", "engine 1x10m @60"] },
    ],
  },
  {
    id: "bar-and-floor", name: "Bar and Floor", split: "Bodyweight strength", level: 1, goals: ["fit", "strength", "muscle"], bodyweight: true,
    about: "Pull-ups, dips and push-ups as the main lifts. Best with a pull-up bar.",
    week: [0, 1, _, 2, _, 3, _],
    days: [
      { name: "Pull", short: "Pull", work: ["pullUp 5x4-8 @150", "chinUp 3x5-8 @120", "rear 3x12-15 @60", "core 3x10-15 @60"] },
      { name: "Push", short: "Push", work: ["dip 4x6-12 @120", "pushUp 4x10-20 @90", "press 3x6-10 @120", "plank 3x45s @60"] },
      { name: "Legs", short: "Legs", work: ["splitSquat 4x8-15 @90", "deadlift 3x8-12 @90", "thrust 3x10-15 @75", "calf 4x12-20 @45"] },
      { name: "Everything", short: "All", work: ["pullUp 4x4-8 @120", "pushUp 4x10-20 @75", "squat 4x12-20 @75", "crunch 3x12-20 @45"] },
    ],
  },
  {
    id: "floor-work", name: "Floor Work", split: "Full body at home", level: 0, goals: ["fit", "muscle"], bodyweight: true,
    about: "A few square metres are enough. Short sessions you can do in the living room.",
    week: [0, _, 1, _, 2, _, _],
    days: [
      { name: "Day A", short: "A", work: ["bodyweight-squat 4x12-20 @60", "push-up 4x8-15 @75", "superman 3x12-15 @45", "plank 3x40s @45"] },
      { name: "Day B", short: "B", work: ["bodyweight-reverse-lunge 3x10-15 @60", "pike-push-ups 3x6-12 @75", "single-leg-glute-bridge 3x10-15 @45", "reverse-crunches 3x12-15 @45"] },
      { name: "Day C", short: "C", work: ["split-squat 3x10-15 @60", "diamond-push-up 3x6-12 @75", "single-leg-romanian-deadlift 3x8-12 @60", "superman 3x12-15 @45", "side-plank 2x30s @45"] },
    ],
  },
  {
    id: "carry-on", name: "Carry-On", split: "Travel, 20 minutes", level: 0, goals: ["fit"], bodyweight: true,
    about: "For hotel rooms and busy days. Two quick circuits that keep you in rhythm.",
    week: [0, _, _, 1, _, _, _],
    days: [
      { name: "Room A", short: "A", work: ["bodyweight-squat 3x15-20 @15", "+push-up 3x8-15 @15", "+superman 3x12-15 @60", "mountain-climbers 3x30s @30"] },
      { name: "Room B", short: "B", work: ["bodyweight-reverse-lunge 3x12-15 @15", "+pike-push-ups 3x6-12 @15", "+bicycle-crunch 3x15-20 @60", "burpee 3x6-10 @45"] },
    ],
  },
];

/** One line of a plan, filled in with a real exercise. */
export interface PlanItem {
  /** Position in the plan's own list, which stays the same when other lines drop out */
  index: number;
  exercise: Exercise;
  /** Other exercises for the same movement that the user has equipment for */
  others: Exercise[];
  sets: number;
  min: number | null;
  max: number | null;
  seconds: number | null;
  rest: number;
  superset: number | null;
}
export interface FilledDay {
  name: string;
  short: string;
  items: PlanItem[];
  sets: number;
  minutes: number;
}
export interface FilledPlan {
  plan: Plan;
  days: FilledDay[];
  perWeek: number;
  minutes: [number, number];
  /** Movements without any fitting exercise */
  missing: number;
  total: number;
}

const PULLS = new Set(["pull-up", "chin-up"]);
const HARD_PRESSES = new Set(["chest-dip", "pike-push-ups", "diamond-push-up", "burpee"]);

/** Without added weight the reps have to do the work, except where the move is hard already. */
function repsFor(ex: Exercise, lo: number, hi: number): [number, number] {
  if (ex.tracking_type !== "bodyweight_reps") return [lo, hi];
  if (PULLS.has(ex.slug)) return [Math.min(lo, 5), Math.min(hi, 10)];
  if (HARD_PRESSES.has(ex.slug)) return [Math.min(lo, 6), Math.min(Math.max(hi, 10), 12)];
  return hi >= 15 ? [lo, hi] : [Math.max(lo, 8), 15];
}

export const canDo = (slug: string, kit: Set<KitId>) => (NEEDS[slug] ?? []).every((k) => kit.has(k));

const LINE = /^(\+?)([\w-]+) (\d+)x(\d+)(?:-(\d+))?([sm]?) @(\d+)$/;

/** Fills a plan with exercises for this equipment. `swaps` holds the user's own picks as "day:line". */
export function fillPlan(plan: Plan, bySlug: Map<string, Exercise>, kit: Set<KitId>, swaps: Record<string, string> = {}): FilledPlan {
  let missing = 0;
  let total = 0;
  const days = plan.days.map((day, d): FilledDay => {
    const items: PlanItem[] = [];
    const taken = new Set(Object.entries(swaps).filter(([k]) => k.startsWith(`${d}:`)).map(([, slug]) => slug));
    let group = -1;
    day.work.forEach((line, index) => {
      const m = LINE.exec(line);
      if (!m) throw new Error(`${plan.id}: ${line}`);
      if (!m[1]) group++;
      total++;
      const all: string[] = MOVES[m[2] as Move] ?? [m[2]];
      const fits = all.filter((slug) => bySlug.has(slug) && canDo(slug, kit));
      const own = swaps[`${d}:${index}`];
      const slug = own && fits.includes(own) ? own : fits.find((s) => !taken.has(s));
      if (!slug) return void missing++;
      taken.add(slug);
      const exercise = bySlug.get(slug)!;
      const lo = Number(m[4]);
      const hi = m[5] ? Number(m[5]) : lo;
      const timed = exercise.tracking_type === "duration" || exercise.tracking_type === "distance_duration";
      const [min, max] = timed ? [null, null] : m[6] ? [10, 15] : repsFor(exercise, lo, hi);
      items.push({
        index,
        exercise,
        others: fits.filter((s) => s !== slug).map((s) => bySlug.get(s)!),
        sets: Number(m[3]),
        min,
        max,
        seconds: !timed ? null : m[6] === "m" ? lo * 60 : m[6] === "s" ? lo : 40,
        rest: Number(m[7]),
        superset: group,
      });
    });
    for (const it of items) {
      // A swap may take what another line would have used; offer only what is still free that day
      it.others = it.others.filter((o) => !items.some((x) => x.exercise.slug === o.slug));
      if (items.filter((x) => x.superset === it.superset).length < 2) it.superset = null;
    }
    const sets = items.reduce((n, i) => n + i.sets, 0);
    const work = items.reduce((s, i) => s + 75 + i.sets * ((i.seconds ?? 40) + i.rest), 0);
    return { name: day.name, short: day.short, items, sets, minutes: Math.max(10, Math.round(work / 300) * 5) };
  });
  const times = days.map((d) => d.minutes);
  return {
    plan,
    days,
    perWeek: plan.week.filter((w) => w !== null).length,
    minutes: [Math.min(...times), Math.max(...times)],
    missing,
    total,
  };
}

/** Sets per muscle over the week; helping muscles count half. */
export function weeklySets(filled: FilledPlan): Partial<Record<string, number>> {
  const out: Record<string, number> = {};
  for (const w of filled.plan.week) {
    if (w === null) continue;
    for (const it of filled.days[w].items) {
      out[it.exercise.primary_muscle] = (out[it.exercise.primary_muscle] ?? 0) + it.sets;
      for (const m of it.exercise.secondary_muscles) out[m] = (out[m] ?? 0) + it.sets / 2;
    }
  }
  return out;
}

export interface Wish {
  days: number;
  goal: Goal;
  level: Level;
  kit: KitId[];
}

/** How far a plan is from what the user asked for; 0 is a perfect match. */
export function distance(f: FilledPlan, wish: Wish): number {
  const { plan } = f;
  const goalAt = plan.goals.indexOf(wish.goal);
  return (
    Math.abs(f.perWeek - wish.days) * 3 +
    (goalAt < 0 ? 5 : goalAt * 0.5) +
    Math.abs(plan.level - wish.level) * 2 +
    (f.missing / f.total) * 12 +
    (plan.bodyweight ? (wish.kit.length > 2 ? 4 : 0) : wish.kit.length === 0 ? 6 : 0)
  );
}

/** Less than three quarters of a plan is no longer that plan. */
export const isUsable = (f: FilledPlan) => f.missing / f.total <= 0.25 && f.days.every((d) => d.items.length >= 3);

export function rankPlans(bySlug: Map<string, Exercise>, wish: Wish): FilledPlan[] {
  const kit = new Set(wish.kit);
  return PLANS.map((p) => fillPlan(p, bySlug, kit))
    .filter(isUsable)
    .sort((a, b) => distance(a, wish) - distance(b, wish));
}

export const repsText = (i: PlanItem) =>
  i.seconds !== null
    ? `${i.sets} × ${i.seconds >= 120 ? `${i.seconds / 60} min` : `${i.seconds} s`}`
    : `${i.sets} × ${i.min === i.max ? i.min : `${i.min}-${i.max}`}`;

/** The routine as the server takes it. */
export function routineBody(day: FilledDay, name: string, folderId: string | null, order: number) {
  return {
    name,
    folder_id: folderId,
    sort_order: order,
    exercises: day.items.map((it, i) => ({
      exercise_id: it.exercise.id,
      order_index: i,
      superset_id: it.superset,
      rest_seconds: it.rest,
      sets: Array.from({ length: it.sets }, (_x, s) => ({
        set_index: s,
        set_type: "normal" as const,
        target_reps: it.min,
        target_reps_min: it.min !== it.max ? it.min : null,
        target_reps_max: it.min !== it.max ? it.max : null,
        target_duration_seconds: it.seconds,
      })),
    })),
  };
}

/** Kinds of equipment there is usually only one of, so a second exercise on it has to wait too. */
const ONE_OF: KitId[] = ["rack", "smith", "pullup", "dips", "ez"];
const KIT_FOR: Record<string, KitId> = {
  barbell: "barbell", trap_bar: "barbell", plate: "barbell", ez_bar: "ez", dumbbell: "dumbbells", kettlebell: "kettlebells",
  cable: "cables", machine: "machines", smith_machine: "smith", band: "bands", cardio_machine: "cardio",
};

/**
 * What to do when the machine is taken: first exercises for the same movement, then others for the
 * same muscle. Nothing that needs the taken equipment, and nothing already in the workout.
 */
export function instead(taken: Pick<Exercise, "slug" | "primary_muscle" | "equipment" | "tracking_type">, all: Exercise[], kit: Set<KitId>, used: Set<string>, max = 6): Exercise[] {
  const busy = (NEEDS[taken.slug] ?? []).filter((k) => ONE_OF.includes(k));
  const free = (e: Exercise) => {
    const needs = NEEDS[e.slug] ?? (KIT_FOR[e.equipment] ? [KIT_FOR[e.equipment]] : []);
    return e.slug !== taken.slug && !used.has(e.id) && needs.every((k) => kit.has(k)) && !needs.some((k) => busy.includes(k));
  };
  const bySlug = new Map(all.map((e) => [e.slug, e]));
  const same = Object.values(MOVES)
    .filter((m: string[]) => m.includes(taken.slug))
    .sort((a: string[], b: string[]) => a.indexOf(taken.slug) - b.indexOf(taken.slug))
    .flat()
    .map((s) => bySlug.get(s));
  const muscle = all
    .filter((e) => e.primary_muscle === taken.primary_muscle && (e.tracking_type === "duration") === (taken.tracking_type === "duration"))
    .sort((a, b) => Number(a.equipment === taken.equipment) - Number(b.equipment === taken.equipment) || Number(a.is_custom) - Number(b.is_custom));
  return [...new Set([...same, ...muscle])].filter((e): e is Exercise => Boolean(e) && free(e!)).slice(0, max);
}
