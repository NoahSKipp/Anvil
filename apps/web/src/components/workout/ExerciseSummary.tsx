import { useMemo, useState } from "react";
import { ChevronDown, Trophy } from "lucide-react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { EQUIPMENT_LABELS, MUSCLE_GROUP_LABELS, formatWeight } from "@anvil/shared";
import { trainedMuscles } from "../../lib/exercise-drawings";
import { METRIC_LABEL, bests, metricsFor, sessionValue, type Best, type Metric, type StatSession } from "../../lib/exercise-stats";
import { withPassed, type RepRecord } from "../../lib/rep-records";
import type { Exercise } from "../../lib/types";
import { cn } from "../ui/primitives";
import { PlateauCard } from "./PlateauCard";

type Unit = "kg" | "lb";
const DAY = 86_400_000;
const RANGES = [
  { id: "90", label: "3 months", days: 90 },
  { id: "365", label: "Year", days: 365 },
  { id: "all", label: "All time", days: Infinity },
];

const clock = (s: number) =>
  s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")} h` : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")} min`;

export function showMetric(metric: Metric, value: number, unit: Unit): string {
  switch (metric) {
    case "weight":
    case "one_rm":
      return `${formatWeight(value, unit)} ${unit}`;
    case "set_volume":
    case "session_volume":
      return `${Math.round(formatWeight(value, unit)).toLocaleString()} ${unit}`;
    case "reps":
    case "session_reps":
      return `${value} reps`;
    case "duration":
    case "session_duration":
      return clock(value);
    case "distance":
      return `${Math.round(value * 100) / 100} km`;
  }
}

/** "Dec 24", with the year once it is another one. */
export function shortDate(at: string): string {
  const d = new Date(at);
  return d.toLocaleDateString(undefined, d.getFullYear() === new Date().getFullYear() ? { month: "short", day: "numeric" } : { day: "numeric", month: "short", year: "numeric" });
}

/** The set behind a record, where it adds something to the value. */
function behind(b: Best, unit: Unit): string | null {
  if (b.metric === "weight") return b.set?.reps ? `${b.set.reps} rep${b.set.reps === 1 ? "" : "s"}` : null;
  if (!b.set?.reps || !b.set.weight_kg || !["one_rm", "set_volume"].includes(b.metric)) return null;
  return `${formatWeight(b.set.weight_kg, unit)} ${unit} × ${b.set.reps}`;
}

function Progress({ sessions, metrics, unit }: { sessions: StatSession[]; metrics: Metric[]; unit: Unit }) {
  const [metric, setMetric] = useState<Metric>(metrics[0]);
  const [range, setRange] = useState(() =>
    sessions.filter((s) => Date.parse(s.performed_at) >= Date.now() - 365 * DAY).length > 1 ? "365" : "all"
  );
  const [picked, setPicked] = useState<number | null>(null);
  const shown = metrics.includes(metric) ? metric : metrics[0];
  const days = RANGES.find((r) => r.id === range)!.days;

  const points = useMemo(
    () =>
      [...sessions].reverse().flatMap((s) => {
        if (Date.parse(s.performed_at) < Date.now() - days * DAY) return [];
        const v = sessionValue(s, shown);
        if (!v) return [];
        const weight = ["weight", "one_rm", "set_volume", "session_volume"].includes(shown);
        return [{ at: s.performed_at, raw: v.value, value: weight ? formatWeight(v.value, unit) : v.value }];
      }),
    [sessions, shown, days, unit]
  );
  const point = points[picked ?? points.length - 1] ?? points[points.length - 1];
  const manyYears = points.length > 1 && points[0].at.slice(0, 4) !== points[points.length - 1].at.slice(0, 4);

  return (
    <section>
      <div className="flex min-h-11 items-center justify-between gap-3">
        <div className="min-w-0 truncate">
          {point ? (
            <>
              <span className="font-stat text-3xl font-bold text-ink">{showMetric(shown, point.raw, unit)}</span>
              <span className="ml-2 text-sm text-ink-muted">{shortDate(point.at)}</span>
            </>
          ) : (
            <span className="text-sm text-ink-muted">Nothing logged in this time</span>
          )}
        </div>
        <label className="relative flex h-11 shrink-0 items-center gap-1 text-sm font-semibold text-ink">
          {RANGES.find((r) => r.id === range)!.label}
          <ChevronDown className="h-4 w-4 text-ink-muted" />
          <select
            aria-label="Time shown"
            value={range}
            onChange={(e) => {
              setRange(e.target.value);
              setPicked(null);
            }}
            className="absolute inset-0 cursor-pointer opacity-0"
          >
            {RANGES.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="-ml-2 h-52">
        {points.length > 0 && (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              key={`${shown}${range}`}
              data={points}
              margin={{ top: 12, right: 8, bottom: 0, left: 0 }}
              onMouseMove={(s) => typeof s?.activeTooltipIndex === "number" && setPicked(s.activeTooltipIndex)}
              onMouseLeave={() => setPicked(null)}
            >
              <CartesianGrid vertical={false} stroke="var(--color-ink)" strokeOpacity={0.08} />
              <XAxis
                dataKey="at"
                axisLine={false}
                tickLine={false}
                tick={{ fill: "var(--color-ink-muted)", fontSize: 12 }}
                minTickGap={28}
                tickFormatter={(at: string) =>
                  manyYears
                    ? `${new Date(at).toLocaleDateString(undefined, { month: "short" })} ’${at.slice(2, 4)}`
                    : new Date(at).toLocaleDateString(undefined, { month: "short", day: "numeric" })
                }
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tick={{ fill: "var(--color-ink-muted)", fontSize: 12 }}
                domain={["auto", "auto"]}
                tickCount={4}
                width={48}
                tickFormatter={(v: number) => (shown.endsWith("duration") ? clock(v).split(" ")[0] : v.toLocaleString())}
              />
              {/* The line above the chart says what is under the finger */}
              <Tooltip content={() => null} cursor={{ stroke: "var(--color-ink-faint)" }} />
              <Line type="monotone" dataKey="value" stroke="var(--color-accent)" strokeWidth={2.5} dot={points.length < 40 ? { r: 3, fill: "var(--color-accent)" } : false} activeDot={{ r: 6 }} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
      <div className="no-scrollbar -mx-5 mt-2 flex gap-2 overflow-x-auto px-5">
        {metrics.map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={shown === m}
            onClick={() => {
              setMetric(m);
              setPicked(null);
            }}
            className={cn(
              "h-10 shrink-0 cursor-pointer rounded-lg px-3.5 text-sm font-semibold",
              shown === m ? "bg-primary text-on-primary" : "bg-raised text-ink-soft hover:text-ink"
            )}
          >
            {METRIC_LABEL[m]}
          </button>
        ))}
      </div>
    </section>
  );
}

function Records({ title, rows, unit, alone }: { title: string; rows: Best[]; unit: Unit; alone: boolean }) {
  return (
    <div className={cn("shrink-0 snap-start rounded-2xl bg-raised p-4", alone ? "w-full" : "w-[88%]")}>
      <div className="flex items-center gap-2 text-sm text-ink-muted">
        <Trophy className="h-4 w-4 text-warning" /> {title}
      </div>
      <dl className="mt-1 divide-y divide-ink/[0.07]">
        {rows.map((b) => (
          <div key={b.metric} className="flex items-center justify-between gap-3 py-3 last:pb-0">
            <dt className="text-sm text-ink">
              {METRIC_LABEL[b.metric]}
              <span className="block text-xs text-ink-muted">{shortDate(b.at)}</span>
            </dt>
            <dd className="whitespace-nowrap text-right">
              <span className="block text-base font-bold tabular-nums text-ink">{showMetric(b.metric, b.value, unit)}</span>
              {behind(b, unit) && <span className="block text-xs tabular-nums text-ink-muted">{behind(b, unit)}</span>}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

const STORED: Partial<Record<Metric, string>> = { weight: "heaviest_weight", one_rm: "best_1rm", set_volume: "best_set_volume", session_volume: "best_session_volume" };

export function ExerciseSummary({
  ex,
  sessions,
  stored,
  repRecords,
  unit,
}: {
  ex: Exercise;
  sessions: StatSession[];
  /** All-time records from the server; they also cover sessions too old to be in the list. */
  stored: Record<string, { value: number; achieved_at: string }>;
  repRecords: RepRecord[];
  unit: Unit;
}) {
  const [setsOpen, setSetsOpen] = useState(true);
  const metrics = metricsFor(ex.tracking_type, sessions);
  const allTime = bests(sessions, metrics).map((b) => {
    const s = stored[STORED[b.metric] ?? ""];
    return s && s.value > b.value + 0.01 ? { ...b, value: s.value, set: null, at: s.achieved_at } : b;
  });
  const recent = bests(sessions, metrics, Date.now() - 90 * DAY);
  const { main, also } = trainedMuscles(ex);
  const list = (ms: typeof main) => ms.map((m) => MUSCLE_GROUP_LABELS[m]).join(", ");
  const reps = withPassed(repRecords);
  const workSets = sessions.flatMap((s) => s.sets.filter((x) => x.is_completed && x.set_type !== "warmup"));

  return (
    <>
      <div>
        <h2 className="text-2xl font-bold leading-tight text-ink">{ex.name}</h2>
        <p className="mt-2 text-sm text-ink-muted">Primary: {list(main)}</p>
        {also.length > 0 && <p className="mt-1 text-sm text-ink-muted">Secondary: {list(also)}</p>}
        <p className="mt-1 text-sm text-ink-muted">
          Equipment: {EQUIPMENT_LABELS[ex.equipment]}
          {ex.is_custom ? " · Custom exercise" : ""}
        </p>
      </div>

      {sessions.length > 0 ? (
        <Progress key={ex.id} sessions={sessions} metrics={metrics} unit={unit} />
      ) : (
        <p className="py-6 text-center text-sm text-ink-muted">Not trained yet</p>
      )}

      <PlateauCard exerciseId={ex.id} unit={unit} />

      {allTime.length > 0 && (
        <section>
          <h3 className="mb-3 text-lg font-bold text-ink">Personal records</h3>
          <div className="no-scrollbar -mx-5 flex snap-x scroll-px-5 gap-3 overflow-x-auto px-5">
            <Records title="All time" rows={allTime} unit={unit} alone={recent.length === 0} />
            {recent.length > 0 && <Records title="Last 3 months" rows={recent} unit={unit} alone={false} />}
          </div>
        </section>
      )}

      {reps.length > 0 && (
        <section>
          <button type="button" onClick={() => setSetsOpen((v) => !v)} aria-expanded={setsOpen} className="flex min-h-11 w-full cursor-pointer items-center justify-between text-left">
            <h3 className="text-lg font-bold text-ink">Set records</h3>
            <ChevronDown className={cn("h-5 w-5 text-ink-muted transition-transform", setsOpen && "rotate-180")} />
          </button>
          {setsOpen && (
            <table className="w-full text-sm tabular-nums">
              <thead>
                <tr className="text-left text-xs text-ink-muted">
                  <th className="w-20 py-2 font-medium">Reps</th>
                  <th className="py-2 font-medium">Best weight</th>
                  <th className="py-2 text-right font-medium">Date</th>
                </tr>
              </thead>
              <tbody>
                {reps.map((r) => (
                  <tr key={r.reps} className="border-t border-ink/[0.07]" title={r.passed ? "You have lifted more weight for more reps" : undefined}>
                    <td className={cn("py-3 text-base font-semibold", r.passed ? "text-ink-faint" : "text-ink")}>{r.reps}</td>
                    <td className={cn("py-3 text-base font-semibold", r.passed ? "text-ink-faint" : "text-ink")}>
                      {formatWeight(r.weight_kg, unit)} {unit}
                    </td>
                    <td className="py-3 text-right text-ink-muted">{shortDate(`${r.date}T12:00:00`)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}

      {sessions.length > 0 && (
        <dl className="grid grid-cols-3 gap-3 border-t border-ink/[0.07] pt-4">
          {[
            ["Sessions", sessions.length],
            ["Sets", workSets.length],
            ["Reps", workSets.reduce((a, s) => a + (s.reps ?? 0), 0)],
          ].filter(([label, value]) => label !== "Reps" || value).map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-ink-muted">{label}</dt>
              <dd className="font-stat text-2xl font-bold text-ink">{value.toLocaleString()}</dd>
            </div>
          ))}
        </dl>
      )}
    </>
  );
}
