export interface WorkoutStreak {
  /** Weeks in a row with a workout, this one included */
  weeks: number;
  /** The longest run so far, this one included */
  longest: number;
  /** Days trained this week, 0 = Monday */
  days: number[];
  /** Day of this workout, 0 = Monday */
  today: number;
  /** First workout of the week: it made the streak longer */
  extended: boolean;
  /** Workouts finished this week */
  workouts: number;
}

const MILESTONES = [4, 8, 12, 26, 52, 78, 104, 156, 208];

const EXTENDED = [
  "Skip next week and it goes cold. Don't.",
  "Another week forged. Do it again next week.",
  "The couch wanted you. You said no.",
  "Strike while it's hot. See you next week.",
];
const AGAIN = [
  "The anvil approves. Come back for more.",
  "Your streak is safe until next Sunday.",
  "Your muscles have filed a complaint.",
  "Good. Now eat something.",
];

/** What the screen after a workout says. The line changes with the numbers, never at random. */
export function streakText(s: WorkoutStreak): { headline: string; line: string } {
  const headline = `week${s.weeks === 1 ? "" : "s"} in a row`;
  if (s.weeks === 1) {
    return {
      headline: "week streak",
      line: s.workouts > 1 ? `Workout ${s.workouts} this week. ${AGAIN[s.workouts % AGAIN.length]}` : "The iron is hot. Train again next week to keep it going.",
    };
  }
  if (!s.extended) return { headline, line: `Workout ${s.workouts} this week. ${AGAIN[s.workouts % AGAIN.length]}` };
  if (MILESTONES.includes(s.weeks)) return { headline, line: s.weeks % 52 === 0 ? "Whole years without a missed week. Unreal." : "That's a milestone. The habit is forged." };
  if (s.weeks === s.longest && s.weeks > 2) return { headline, line: "Your longest streak ever. Don't stop now." };
  return { headline, line: EXTENDED[s.weeks % EXTENDED.length] };
}
