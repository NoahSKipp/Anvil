import { useQuery } from "@tanstack/react-query";
import { ChevronRight, ExternalLink } from "lucide-react";
import { apiGet } from "../../lib/api";
import { plateauAdvice, plateauText, type Advice, type Plateau } from "../../lib/plateau";
import { useWorkoutPrefs } from "../../lib/workout-prefs";
import { useAuthStore } from "../../stores/auth-store";
import { Card } from "../ui/primitives";

/** Every lift that stands still; none when the hints are off. One request serves the whole app. */
export function usePlateaus(): Plateau[] | undefined {
  const { prefs } = useWorkoutPrefs();
  const { data } = useQuery({
    queryKey: ["analytics", "plateaus"],
    queryFn: () => apiGet<{ plateaus: Plateau[] }>("/api/v1/analytics/plateaus"),
    staleTime: 30 * 60_000,
    retry: false, // A server from before 0.59.0 does not have it
    enabled: prefs.showPlateaus,
  });
  return prefs.showPlateaus ? data?.plateaus : undefined;
}

function AdviceItem({ advice }: { advice: Advice }) {
  return (
    <li>
      <h4 className="text-sm font-semibold text-ink">{advice.title}</h4>
      <p className="mt-0.5 text-sm text-ink-soft">{advice.text}</p>
      <a
        href={advice.source.url}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-1 py-1.5 text-xs text-ink-muted underline hover:text-ink"
      >
        {advice.source.label} <ExternalLink className="h-3 w-3" aria-hidden="true" />
      </a>
    </li>
  );
}

/** On the exercise page: that a lift stands still, and what the user's own log says about why. */
export function PlateauCard({ exerciseId, unit }: { exerciseId: string; unit: "kg" | "lb" }) {
  const effort = useAuthStore((s) => s.user?.rpe_mode) ?? "rpe";
  const plateau = usePlateaus()?.find((p) => p.exercise_id === exerciseId);
  if (!plateau) return null;
  const { title, text } = plateauText(plateau, unit);
  const { change, know } = plateauAdvice(plateau, effort);
  return (
    <section className="space-y-4 rounded-2xl bg-surface p-4">
      <div>
        <h3 className="font-display text-xl font-bold text-ink">{title}</h3>
        <p className="mt-1 text-sm text-ink-muted">{text}</p>
      </div>
      <div className="border-t border-ink/[0.07] pt-4">
        <h4 className="mb-2 text-xs font-medium text-ink-muted">
          {change.length > 1 ? "Pick one and give it six weeks" : change.length === 1 ? "Try this for six weeks" : "Nothing in your log stands out"}
        </h4>
        {change.length > 0 ? (
          <ul className="space-y-3">{change.map((a) => <AdviceItem key={a.id} advice={a} />)}</ul>
        ) : (
          <p className="text-sm text-ink-soft">Keep going and aim for one more rep, or the smallest weight step you have.</p>
        )}
      </div>
      <div className="border-t border-ink/[0.07] pt-4">
        <h4 className="mb-2 text-xs font-medium text-ink-muted">Good to know</h4>
        <ul className="space-y-3">{know.map((a) => <AdviceItem key={a.id} advice={a} />)}</ul>
        <p className="mt-2 text-xs text-ink-faint">General training advice, not medical advice. If the lift hurts, have it looked at.</p>
      </div>
    </section>
  );
}

/** In Statistics: all lifts that stand still. */
export function PlateauList({ onOpen }: { onOpen: (exerciseId: string) => void }) {
  const plateaus = usePlateaus();
  if (!plateaus) return null;
  return (
    <Card className="p-5">
      <h2 className="text-sm font-semibold text-ink">Lifts without progress</h2>
      {plateaus.length === 0 ? (
        <p className="mt-1 text-sm text-ink-muted">
          None right now. A lift shows up here after six weeks and six sessions without a new best.
        </p>
      ) : (
        <ul className="mt-2 divide-y divide-ink/[0.07]">
          {plateaus.map((p) => (
            <li key={p.exercise_id}>
              <button type="button" onClick={() => onOpen(p.exercise_id)} className="flex w-full items-center gap-3 py-3 text-left cursor-pointer">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-ink">{p.exercise_name}</span>
                  <span className="block text-xs text-ink-muted">
                    {p.status === "declining" ? "Going down" : "No progress"} for {p.weeks} weeks
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-ink-faint" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
