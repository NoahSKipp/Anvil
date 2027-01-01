import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Share2 } from "lucide-react";
import { apiDelete, apiGet, apiPost } from "../../lib/api";
import { shareLink } from "../../lib/native-image";
import { getPublicBaseUrl } from "../../lib/platform";
import { useSharedRoutine } from "../../lib/shared-routine";
import type { Routine, RoutineExercise, RoutineSet } from "../../lib/types";
import { BrandLogo, BrandWordmark } from "../ui/BrandMark";
import { Button, Modal, Skeleton, useToast } from "../ui/primitives";
import { ExerciseThumbnail } from "./ExerciseMedia";

type SharedSet = Omit<RoutineSet, "id" | "target_weight_kg">;
interface Shared {
  name: string;
  notes: string | null;
  shared_by: string;
  exercises: Array<Omit<RoutineExercise, "id" | "exercise_id" | "sets"> & { sets: SharedSet[] }>;
}

const goal = (s: SharedSet) =>
  s.target_duration_seconds
    ? `${s.target_duration_seconds} s`
    : s.target_reps_min && s.target_reps_max
      ? `${s.target_reps_min}-${s.target_reps_max}`
      : s.target_reps
        ? String(s.target_reps)
        : "";

/** "3 × 8-10", or each set's reps when they differ. */
function setsText(sets: SharedSet[]): string {
  const work = sets.filter((s) => s.set_type !== "warmup");
  const warm = sets.length - work.length;
  const goals = work.map(goal);
  const same = goals.every((g) => g === goals[0]);
  const main = !goals.some(Boolean) ? `${work.length} ${work.length === 1 ? "set" : "sets"}` : same ? `${work.length} × ${goals[0]}` : goals.map((g) => g || "any").join(", ");
  return warm ? `${main}, ${warm} warm-up` : main;
}

const useShared = (token: string) =>
  useQuery({
    queryKey: ["shared-routine", token],
    queryFn: () => apiGet<{ routine: Shared }>(`/api/v1/shared-routines/${token}`),
    staleTime: 60_000,
    retry: false,
  });

function Exercises({ routine }: { routine: Shared }) {
  return (
    <>
      {routine.notes && <p className="text-sm text-ink-soft whitespace-pre-line">{routine.notes}</p>}
      <ol className="divide-y divide-ink/[0.06]">
        {routine.exercises.map((e, i) => (
          <li key={i} className="flex gap-3 py-3">
            <ExerciseThumbnail name={e.exercise_name} slug={e.exercise_slug} imageUrls={e.image_urls} className="h-12 w-12 shrink-0 rounded-lg" />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-ink">{e.exercise_name}</div>
              <div className="text-sm text-ink-muted tabular-nums">
                {setsText(e.sets)}
                {e.rest_seconds ? ` · ${e.rest_seconds} s rest` : ""}
              </div>
              {e.notes && <div className="mt-1 text-sm text-ink-soft whitespace-pre-line">{e.notes}</div>}
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}

/** What somebody without an account, or not signed in, sees behind a link. */
export function SharedRoutinePage({ token, onSignIn }: { token: string; onSignIn: () => void }) {
  const { data, error } = useShared(token);
  const close = useSharedRoutine((s) => s.close);
  return (
    <div className="min-h-screen bg-canvas px-4 pb-32 pt-8">
      <div className="mx-auto max-w-md space-y-5">
        <div className="flex items-center gap-3">
          <BrandLogo className="h-10 w-10" />
          <BrandWordmark size="md" />
        </div>
        {error ? (
          <>
            <p className="text-ink">{error.message}</p>
            <Button onClick={close}>Go to Anvil</Button>
          </>
        ) : !data ? (
          <Skeleton className="h-80 rounded-2xl" />
        ) : (
          <>
            <div>
              <h1 className="font-display text-4xl font-bold leading-tight text-ink">{data.routine.name}</h1>
              <p className="text-sm text-ink-muted">A routine by {data.routine.shared_by}</p>
            </div>
            <Exercises routine={data.routine} />
            <div className="fixed inset-x-0 bottom-0 bg-canvas/95 px-4 py-4 safe-pb">
              <div className="mx-auto max-w-md">
                <Button className="w-full" onClick={onSignIn}>
                  Sign in to add it
                </Button>
                <p className="mt-2 text-center text-xs text-ink-muted">In the phone app: Workout, Import, then paste the link.</p>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export function SharedRoutineModal({ token, onAdded }: { token: string; onAdded: () => void }) {
  const { data, error } = useShared(token);
  const close = useSharedRoutine((s) => s.close);
  const qc = useQueryClient();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);

  const add = async () => {
    setBusy(true);
    try {
      const { routine } = await apiPost<{ routine: Routine }>(`/api/v1/shared-routines/${token}/add`);
      void qc.invalidateQueries({ queryKey: ["routines"] });
      void qc.invalidateQueries({ queryKey: ["exercises"] });
      toast(`${routine.name} is in your routines`, "success");
      close();
      onAdded();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not add the routine", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open onOpenChange={(o) => !o && close()} title={data?.routine.name ?? "Shared routine"} description={data ? `By ${data.routine.shared_by}` : undefined} maxWidth="max-w-md">
      {error ? (
        <p className="text-sm text-ink">{error.message}</p>
      ) : !data ? (
        <Skeleton className="h-60 rounded-xl" />
      ) : (
        <div className="space-y-4">
          <Exercises routine={data.routine} />
          <Button className="w-full" disabled={busy} onClick={() => void add()}>
            Add to my routines
          </Button>
        </div>
      )}
    </Modal>
  );
}

/** Creates, sends and ends the link to one of your routines. */
export function ShareRoutineModal({ routine, onClose }: { routine: Routine; onClose: () => void }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const path = `/api/v1/routines/${routine.id}/link`;
  const key = ["routine-link", routine.id];
  const { data, error } = useQuery({ queryKey: key, queryFn: () => apiGet<{ token: string | null }>(path), retry: false });
  const link = data?.token ? `${getPublicBaseUrl()}/r/${data.token}` : null;

  const change = async (on: boolean) => {
    setBusy(true);
    try {
      qc.setQueryData(key, on ? await apiPost(path) : await apiDelete(path));
      if (!on) toast("The link no longer works", "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not change the link", "error");
    } finally {
      setBusy(false);
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link!);
      toast("Link copied", "success");
    } catch {
      toast("Could not copy. Press and hold the link instead.", "error");
    }
  };

  return (
    <Modal open onOpenChange={(o) => !o && onClose()} title="Share link" description={routine.name} maxWidth="max-w-sm">
      <div className="space-y-4">
        <p className="text-sm text-ink-soft">
          Anyone with the link sees your name, the exercises, sets, reps, rest times and your notes in this routine, and can add a copy. Your weights are left out.
        </p>
        {error ? (
          <p className="text-sm text-ink">{error.message}</p>
        ) : !data ? (
          <Skeleton className="h-11 rounded-xl" />
        ) : link ? (
          <>
            <div className="select-all break-all rounded-lg bg-well px-3 py-3 text-sm text-ink">{link}</div>
            <div className="flex gap-2">
              <Button
                className="flex-1"
                onClick={async () => {
                  if (!(await shareLink(`${routine.name}: ${link}`))) await copy();
                }}
              >
                <Share2 className="h-4 w-4" /> Send
              </Button>
              <Button variant="secondary" className="flex-1" onClick={() => void copy()}>
                <Copy className="h-4 w-4" /> Copy
              </Button>
            </div>
            <p className="text-sm text-ink-muted">Changes to the routine show up under the same link.</p>
            <Button variant="outline" className="w-full" disabled={busy} onClick={() => void change(false)}>
              Stop sharing
            </Button>
          </>
        ) : (
          <Button className="w-full" disabled={busy} onClick={() => void change(true)}>
            Create link
          </Button>
        )}
      </div>
    </Modal>
  );
}
