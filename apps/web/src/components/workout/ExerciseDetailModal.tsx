import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { formatWeight } from "@anvil/shared";
import { ApiError, apiGet } from "../../lib/api";
import { resolveExerciseMedia } from "../../lib/exercise-media";
import type { Exercise } from "../../lib/types";
import type { RepRecord } from "../../lib/rep-records";
import { useAuthStore } from "../../stores/auth-store";
import { Modal, cn } from "../ui/primitives";
import { ExerciseDemoPlayer } from "./ExerciseMedia";
import { ExerciseLeaderboard } from "./ExerciseLeaderboard";
import { ExerciseSummary } from "./ExerciseSummary";

interface ExerciseHistoryResponse {
  exercise: Exercise;
  sessions: Array<{
    workout_id: string;
    workout_title: string;
    performed_at: string;
    best_weight_kg: number;
    best_epley_1rm_kg: number;
    best_brzycki_1rm_kg: number;
    session_volume_kg: number;
    prs: Array<{ id: string; record_type: string; value: number }>;
    sets: Array<{
      id: string;
      set_index: number;
      set_type: string;
      weight_kg: number | null;
      reps: number | null;
      distance_km: number | null;
      duration_seconds: number | null;
      rpe: number | null;
      is_completed: boolean;
      estimated_1rm_kg?: number | null;
      set_volume_kg?: number | null;
    }>;
  }>;
  progression: Array<{
    date: string;
    best_weight_kg: number;
    epley_1rm_kg: number;
    brzycki_1rm_kg: number;
    session_volume_kg: number;
  }>;
}

type DetailTab = "summary" | "history" | "howto" | "leaderboard";

function splitInstructions(text: string): string[] {
  const byLine = text
    .split(/\r?\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (byLine.length > 1) return byLine;
  const bySentence = text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return bySentence.length > 1 ? bySentence : [text];
}

export function ExerciseDetailModal({
  exerciseId,
  onClose,
}: {
  exerciseId: string | null;
  onClose: () => void;
}) {
  const unit = useAuthStore((s) => s.user?.weight_unit ?? "kg");
  const [tab, setTab] = useState<DetailTab>("summary");

  useEffect(() => {
    setTab("summary");
  }, [exerciseId]);

  const { data: detail, error } = useQuery({
    queryKey: ["exercise-detail", exerciseId],
    queryFn: () =>
      apiGet<{
        exercise: Exercise;
        personal_records: Record<string, { value: number; achieved_at: string }>;
        rep_records?: RepRecord[];
      }>(`/api/v1/exercises/${exerciseId}`),
    enabled: Boolean(exerciseId),
  });

  const { data: history } = useQuery({
    queryKey: ["exercise-history", exerciseId],
    queryFn: () => apiGet<ExerciseHistoryResponse>(`/api/v1/exercises/${exerciseId}/history?limit=200`),
    enabled: Boolean(exerciseId),
  });

  const ex = detail?.exercise ?? history?.exercise;
  const resolvedMedia = ex ? resolveExerciseMedia(ex.name, ex.image_urls, ex.slug) : [];
  const steps = ex?.instructions ? splitInstructions(ex.instructions) : [];

  return (
    <Modal
      open={Boolean(exerciseId)}
      onOpenChange={(o) => !o && onClose()}
      title={ex?.name ?? "Exercise"}
      maxWidth="max-w-2xl"
      fullScreenMobile
    >
      {!ex && error && (
        <p className="py-10 text-center text-sm text-ink-muted">
          {error instanceof ApiError && error.status === 404
            ? "This is someone else's custom exercise, so it has no page in your library."
            : "Could not load this exercise. Check your connection and try again."}
        </p>
      )}
      {ex && (
        <div className="space-y-5">
          {/* Plain text tabs with an underline */}
          <div className="flex border-b border-ink/[0.08] -mx-1" role="tablist">
            {([
              { id: "summary", label: "Summary" },
              { id: "history", label: "History" },
              { id: "howto", label: "How-To" },
              { id: "leaderboard", label: "Leaderboard" },
            ] as const).map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={cn(
                  "relative grow py-3 text-sm font-semibold transition-colors cursor-pointer",
                  tab === t.id ? "text-ink" : "text-ink-faint hover:text-ink"
                )}
              >
                {t.label}
                {tab === t.id && (
                  <span className="absolute inset-x-1 -bottom-px h-0.5 rounded-full bg-ink" />
                )}
              </button>
            ))}
          </div>

          {tab === "summary" && (
            <div className="space-y-6 min-w-0">
              <ExerciseDemoPlayer
                name={ex.name}
                slug={ex.slug}
                imageUrls={resolvedMedia}
                primaryMuscle={ex.primary_muscle}
                secondaryMuscles={ex.secondary_muscles ?? []}
              />

              <ExerciseSummary ex={ex} sessions={history?.sessions ?? []} stored={detail?.personal_records ?? {}} repRecords={detail?.rep_records ?? []} unit={unit} />
            </div>
          )}

          {tab === "leaderboard" && <ExerciseLeaderboard ex={ex} unit={unit} />}

          {tab === "history" && (
            <div className="space-y-4">
              {(history?.sessions ?? []).length === 0 ? (
                <div className="py-12 text-center text-sm text-ink-faint">
                  No completed sessions for this exercise yet.
                </div>
              ) : (
                history?.sessions.map((s) => (
                  <div key={s.workout_id} className="rounded-2xl bg-surface p-4">
                    <div className="flex items-baseline justify-between gap-2 mb-2">
                      <div className="min-w-0">
                        <div className="text-base font-semibold text-ink truncate">{s.workout_title}</div>
                        <div className="text-sm text-ink-faint">
                          {new Date(s.performed_at).toLocaleDateString()}
                        </div>
                      </div>
                      {s.prs.length > 0 && (
                        <span className="text-sm font-semibold text-warning shrink-0">
                          {s.prs.length} PR{s.prs.length > 1 ? "s" : ""}
                        </span>
                      )}
                    </div>
                    <ol className="divide-y divide-ink/[0.06]">
                      {s.sets.map((st, i) => (
                        <li key={st.id} className="flex items-center justify-between py-2 text-sm">
                          <span className="text-ink-faint w-12">
                            {st.set_type === "warmup"
                              ? "Warm-up"
                              : st.set_type === "failure"
                              ? "Failure"
                              : st.set_type === "dropset"
                              ? "Drop"
                              : i + 1}
                          </span>
                          <span className="text-ink font-medium tabular-nums">
                            {st.distance_km !== null
                              ? `${st.distance_km} km${st.duration_seconds ? ` · ${Math.round(st.duration_seconds / 60)} min` : ""}`
                              : `${st.weight_kg !== null ? `${formatWeight(st.weight_kg, unit)} ${unit} × ` : ""}${
                                  st.reps ?? (st.duration_seconds ? `${st.duration_seconds}s` : "–")
                                }`}
                          </span>
                        </li>
                      ))}
                    </ol>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === "howto" && (
            <div className="space-y-5">
              <ExerciseDemoPlayer
                name={ex.name}
                slug={ex.slug}
                imageUrls={resolvedMedia}
                primaryMuscle={ex.primary_muscle}
                secondaryMuscles={ex.secondary_muscles ?? []}
              />
              {steps.length > 0 ? (
                <ol className="space-y-3">
                  {steps.map((step, i) => (
                    <li key={i} className="flex gap-3 text-sm text-ink-soft leading-relaxed">
                      <span className="text-ink-faint font-semibold w-5 shrink-0">{i + 1}.</span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-sm text-ink-faint">No instructions for this exercise yet.</p>
              )}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
