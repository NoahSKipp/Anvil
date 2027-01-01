import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ApiError, apiGet } from "../../lib/api";
import { formatWeight } from "@anvil/shared";
import { METRIC_LABEL, nextUp, type Metric } from "../../lib/exercise-stats";
import type { Exercise } from "../../lib/types";
import { UserAvatar } from "../layout/AppShell";
import { Skeleton, cn } from "../ui/primitives";
import { showMetric } from "./ExerciseSummary";

interface Entry {
  rank: number;
  is_me: boolean;
  user: { id: string; display_name: string; username: string | null; avatar_url: string | null };
  value: number;
  weight_kg: number | null;
  reps: number | null;
}

const MEDAL = ["bg-[#f2c230]", "bg-[#b9c0c2]", "bg-[#c07a3e]"];

/** The people one follows and oneself, by their best set. */
export function ExerciseLeaderboard({ ex, unit }: { ex: Exercise; unit: "kg" | "lb" }) {
  const choices: Metric[] =
    ex.tracking_type === "weight_reps" ? ["weight", "one_rm"] : ex.tracking_type === "duration" ? ["duration"] : ex.tracking_type === "distance_duration" ? ["distance"] : ["reps"];
  const [picked, setPicked] = useState<Metric>(choices[0]);
  const by = choices.includes(picked) ? picked : choices[0];
  const { data, error } = useQuery({
    queryKey: ["exercise-leaderboard", ex.id, by],
    queryFn: () => apiGet<{ entries: Entry[] }>(`/api/v1/exercises/${ex.id}/leaderboard?by=${by}`),
  });
  const next = data && nextUp(data.entries);

  return (
    <section>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-ink">{METRIC_LABEL[by]}</h2>
          <p className="text-sm text-ink-muted">People you follow</p>
        </div>
        {choices.length > 1 && (
          <div className="flex shrink-0 rounded-lg bg-raised p-1">
            {choices.map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={by === m}
                onClick={() => setPicked(m)}
                className={cn("h-9 cursor-pointer rounded-md px-3 text-sm font-semibold", by === m ? "bg-primary text-on-primary" : "text-ink-soft")}
              >
                {m === "weight" ? "Weight" : "1RM"}
              </button>
            ))}
          </div>
        )}
      </div>

      {error ? (
        <p className="py-10 text-center text-sm text-ink-muted">
          {error instanceof ApiError && error.status === 404 ? "Your server needs an update for this." : "Could not load the leaderboard."}
        </p>
      ) : !data ? (
        <div className="mt-4 space-y-2">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-14 w-full rounded-lg" />
          ))}
        </div>
      ) : data.entries.length === 0 ? (
        <p className="py-10 text-center text-sm text-ink-muted">Nobody has logged this yet</p>
      ) : (
        <>
          {next && (
            <p className="mt-4 rounded-lg bg-raised px-3 py-2.5 text-sm text-ink">
              <strong>{showMetric(by, by === "reps" ? next.gap : Math.round(next.gap * 100) / 100, unit)}</strong> behind {next.entry.user.display_name}
            </p>
          )}
          <ol className="-mx-5 mt-3">
            {data.entries.map((e) => (
              <li key={e.user.id} className={cn("flex items-center gap-3 border-b border-ink/[0.07] px-5 py-3", e.is_me && "bg-raised")}>
                <span
                  className={cn(
                    "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-bold tabular-nums",
                    e.rank <= 3 ? `${MEDAL[e.rank - 1]} text-[#1b2022]` : "text-ink"
                  )}
                >
                  {e.rank}
                </span>
                <UserAvatar name={e.user.display_name} avatarUrl={e.user.avatar_url} size="md" />
                <span className={cn("min-w-0 flex-1 truncate text-base text-ink", e.is_me && "font-bold")}>{e.is_me ? "You" : e.user.display_name}</span>
                <span className="text-right">
                  <span className="block text-base font-bold tabular-nums text-ink">{showMetric(by, e.value, unit)}</span>
                  {(by === "weight" || by === "one_rm") && e.reps && e.weight_kg ? (
                    <span className="block text-xs tabular-nums text-ink-muted">
                      {by === "one_rm" ? `${formatWeight(e.weight_kg, unit)} ${unit} × ${e.reps}` : `${e.reps} rep${e.reps === 1 ? "" : "s"}`}
                    </span>
                  ) : null}
                </span>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}
