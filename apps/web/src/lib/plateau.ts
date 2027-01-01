import { formatWeight, rpeToRir } from "@anvil/shared";

export interface PlateauSign {
  id: string;
  value: number;
}
export interface Plateau {
  exercise_id: string;
  exercise_name: string;
  status: "flat" | "declining";
  weeks: number;
  sessions: number;
  best_kg: number;
  best_at: string;
  change_pct: number;
  /** What stands out in the user's own log, found by the server */
  signs: PlateauSign[];
}

export interface Advice {
  id: string;
  title: string;
  text: string;
  source: { label: string; url: string };
}

/** The research behind each piece of advice. Only claims that the linked paper makes. */
const SOURCES = {
  rest: { label: "Schoenfeld 2016", url: "https://pubmed.ncbi.nlm.nih.gov/26605807/" },
  volume: { label: "Pelland 2024", url: "https://sportrxiv.org/index.php/server/preprint/view/460" },
  load: { label: "Schoenfeld 2017", url: "https://pubmed.ncbi.nlm.nih.gov/28834797/" },
  failure: { label: "Robinson 2024", url: "https://link.springer.com/article/10.1007/s40279-024-02069-2" },
  sleep: { label: "Craven 2022", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC9584849/" },
  protein: { label: "Morton 2018", url: "https://pubmed.ncbi.nlm.nih.gov/28698222/" },
  deficit: { label: "Murphy & Koehler 2022", url: "https://pubmed.ncbi.nlm.nih.gov/34623696/" },
  deload: { label: "Coleman 2024", url: "https://peerj.com/articles/16777" },
  slow: { label: "Latella 2020", url: "https://www.ncbi.nlm.nih.gov/pmc/articles/PMC7448836/" },
};

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, "0")}`;
const hours = (minutes: number) => `${Math.floor(minutes / 60)} h ${Math.round(minutes % 60)} min`;

/** Effort in the scale the person logs; the server always reports RPE. */
type Effort = "rpe" | "rir";
const effortText = (rpe: number, effort: Effort) => (effort === "rir" ? `RIR ${rpeToRir(rpe)}` : `RPE ${rpe}`);

/** In order of how directly each one bears on strength. */
const ADVICE: Array<{ id: string; make: (value: number, effort: Effort) => Omit<Advice, "id"> }> = [
  {
    id: "rest",
    make: (v) => ({
      title: "Rest longer",
      text: `You start the next set quickly: about ${clock(v)} from one finished set to the next. Trained lifters who rested 3 minutes gained more strength than those who rested 1 minute.`,
      source: SOURCES.rest,
    }),
  },
  {
    id: "frequency",
    make: (v) => ({
      title: "Train it on more days",
      text: `You do this lift about ${v === 1 ? "once" : `${v} times`} a week. Training a lift more often goes along with bigger strength gains. Try spreading the same sets over two days.`,
      source: SOURCES.volume,
    }),
  },
  {
    id: "load",
    make: (v) => ({
      title: "Add some heavier sets",
      text: `Your sets are mostly around ${v} reps. That can build just as much muscle, but heavier weights raise your max more. Try a few sets of 3 to 6 reps first.`,
      source: SOURCES.load,
    }),
  },
  {
    id: "sets",
    make: (v) => ({
      title: "Add a set or two",
      text: `This muscle gets about ${v} sets a week, counting half for exercises where it only helps. More sets bring more progress, and most of all when you do few.`,
      source: SOURCES.volume,
    }),
  },
  {
    id: "hard",
    make: (v, effort) => ({
      title: "Stop a rep or two earlier",
      text: `Your sets average ${effortText(v, effort)}, so nearly all go to the limit. Strength gains were similar with a few reps left in the tank, so you can hold back without losing progress.`,
      source: SOURCES.failure,
    }),
  },
  {
    id: "easy",
    make: (v, effort) => ({
      title: "Push closer to your limit",
      text: `Your sets average ${effortText(v, effort)}, which leaves more than 3 reps in the tank. Muscle growth gets better the closer a set comes to failure.`,
      source: SOURCES.failure,
    }),
  },
  {
    id: "sleep",
    make: (v) => ({
      title: "Sleep more",
      text: `You slept ${hours(v)} a night on average. Nights of 6 hours or less lower strength a little.`,
      source: SOURCES.sleep,
    }),
  },
  {
    id: "protein",
    make: (v) => ({
      title: "Eat more protein",
      text: `You logged about ${v} g per kg of body weight a day. More protein helps to build muscle up to about 1.6 g per kg.`,
      source: SOURCES.protein,
    }),
  },
];

/** At most three things to change, then what helps to judge the plateau. */
export function plateauAdvice(p: Plateau, effort: Effort = "rpe"): { change: Advice[]; know: Advice[] } {
  const value = (id: string) => p.signs.find((s) => s.id === id)?.value;
  const change = ADVICE.flatMap((a) => {
    const v = value(a.id);
    return v === undefined ? [] : [{ id: a.id, ...a.make(v, effort) }];
  }).slice(0, 3);

  const know: Advice[] = [];
  const lost = value("weight_loss");
  if (lost !== undefined) {
    know.push({
      id: "weight_loss",
      title: "You are losing weight",
      text: `You are down ${lost}%. Eating too little slows muscle growth, but on average not strength gains. If you want to lose weight, holding your lifts is a good result.`,
      source: SOURCES.deficit,
    });
  }
  if (p.status === "declining") {
    know.push({
      id: "deload",
      title: "Go lighter rather than stop",
      text: "If you feel worn out, take an easier week. A full week off is not a shortcut: in a 9-week study, people who took one gained less leg strength and no extra muscle.",
      source: SOURCES.deload,
    });
  } else {
    know.push({
      id: "slow",
      title: "Slow can be normal",
      text: "The stronger you are, the slower it goes: in 15 years of powerlifting results, the strongest men improved about half as fast as the least strong.",
      source: SOURCES.slow,
    });
  }
  return { change, know };
}

export function plateauText(p: Plateau, unit: "kg" | "lb"): { title: string; text: string } {
  const best = `${formatWeight(p.best_kg, unit)} ${unit}`;
  const date = new Date(p.best_at).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  return p.status === "declining"
    ? { title: `Going down for ${p.weeks} weeks`, text: `Your estimated max was ${best} on ${date}. Over the ${p.sessions} sessions since, it fell by about ${Math.abs(Math.round(p.change_pct))}%.` }
    : { title: `No progress for ${p.weeks} weeks`, text: `Your estimated max was ${best} on ${date}. In the ${p.sessions} sessions since, you have not clearly beaten it.` };
}
