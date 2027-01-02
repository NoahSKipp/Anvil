import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Timer, Trash2 } from "lucide-react";
import { apiDelete, apiGet, apiPatch, apiPost } from "../../lib/api";
import { FAST_GOALS, fastProgress, hoursText, toLocalInput } from "../../lib/fasting";
import { onAppActive } from "../../lib/local-day";
import type { Fast } from "../../lib/types";
import { Button, Card, Input, Label, Modal, cn, useToast } from "../ui/primitives";

const GOAL_KEY = "anvil_fast_goal";
const clock = (d: Date) => {
  const sameDay = d.toDateString() === new Date().toDateString();
  return d.toLocaleString(undefined, { ...(sameDay ? {} : { weekday: "short" }), hour: "2-digit", minute: "2-digit" });
};

function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => onAppActive(() => setNow(Date.now())), []);
  return now;
}

export function FastingCard() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const now = useNow();
  const [sheet, setSheet] = useState<"start" | "edit" | null>(null);
  const [goal, setGoal] = useState(() => Number(localStorage.getItem(GOAL_KEY)) || 16);
  const [start, setStart] = useState("");
  const { data } = useQuery({
    queryKey: ["fasting"],
    queryFn: () => apiGet<{ current: Fast | null; recent: Fast[] }>("/api/v1/fasting"),
  });
  const change = useMutation({
    mutationFn: (run: () => Promise<unknown>) => run(),
    onSuccess: () => {
      setSheet(null);
      return queryClient.invalidateQueries({ queryKey: ["fasting"] });
    },
    onError: (err: Error) => toast(err.message, "error"),
  });

  // A server from before this existed has no answer
  if (!data) return null;
  const { current, recent } = data;
  const p = current && fastProgress(current, Math.max(now, Date.parse(current.started_at)));

  const open = (what: "start" | "edit") => {
    setStart(toLocalInput(current ? new Date(current.started_at) : new Date()));
    if (current) setGoal(current.goal_hours);
    setSheet(what);
  };
  const save = () => {
    localStorage.setItem(GOAL_KEY, String(goal));
    const body = { goal_hours: goal, started_at: new Date(start).toISOString() };
    change.mutate(() => (current ? apiPatch(`/api/v1/fasting/${current.id}`, body) : apiPost("/api/v1/fasting", body)));
  };
  const end = (f: Fast) =>
    change.mutate(async () => {
      await apiPatch(`/api/v1/fasting/${f.id}`, { ended_at: new Date().toISOString() });
      toast(`Fasted for ${hoursText(Date.now() - Date.parse(f.started_at))}`, "success", {
        label: "Undo",
        onClick: () =>
          change.mutate(async () => {
            await apiDelete(`/api/v1/fasting/${f.id}`);
            await apiPost("/api/v1/fasting", { goal_hours: f.goal_hours, started_at: f.started_at });
          }),
      });
    });

  return (
    <Card className="p-4 font-nutrition">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-sm font-semibold text-ink">
          <Timer className="h-4 w-4 text-ink-soft" /> Fasting
        </span>
        {current ? (
          <div className="flex gap-1.5">
            <Button size="sm" variant="ghost" aria-label="Change start or goal" onClick={() => open("edit")}>
              <Pencil className="h-4 w-4" />
            </Button>
            <Button size="sm" variant="secondary" disabled={change.isPending} onClick={() => end(current)}>
              End
            </Button>
          </div>
        ) : (
          <Button size="sm" variant="secondary" onClick={() => open("start")}>
            Start
          </Button>
        )}
      </div>

      {current && p && (
        <div className="mt-3">
          <div className="flex items-baseline justify-between gap-3">
            <span className="font-stat text-3xl font-bold leading-none text-ink tabular-nums">{hoursText(p.elapsed)}</span>
            <span className="text-xs text-ink-muted tabular-nums">
              {p.reached ? `${current.goal_hours} h reached` : `${current.goal_hours} h at ${clock(p.goalAt)}`}
            </span>
          </div>
          <div className="mt-3 h-3 overflow-hidden rounded-sm bg-well">
            <div className={cn("h-full", p.reached ? "bg-success" : "bg-accent")} style={{ width: `${p.share * 100}%` }} />
          </div>
        </div>
      )}

      <Modal open={sheet !== null} onOpenChange={(o) => !o && setSheet(null)} title={current ? "Change fast" : "Start a fast"} maxWidth="max-w-sm">
        <div className="space-y-4 font-nutrition">
          <div>
            <Label>Hours</Label>
            <div className="grid grid-cols-5 gap-1.5">
              {FAST_GOALS.map((h) => (
                <Button key={h} variant={goal === h ? "primary" : "secondary"} aria-pressed={goal === h} className="px-0" onClick={() => setGoal(h)}>
                  {h}
                </Button>
              ))}
            </div>
          </div>
          <div>
            <Label htmlFor="fast-start">Started</Label>
            <Input id="fast-start" type="datetime-local" value={start} max={toLocalInput(new Date())} onChange={(e) => setStart(e.target.value)} />
          </div>
          <Button className="w-full" disabled={!start || change.isPending} onClick={save}>
            {current ? "Save" : "Start"}
          </Button>
          <p className="text-xs text-ink-muted">
            Not suitable if you are pregnant, have diabetes or have had an eating disorder. Ask your doctor first.
          </p>
          {recent.length > 0 && (
            <ul className="divide-y divide-ink/[0.06] border-t border-ink/[0.06]">
              {recent.map((f) => (
                <li key={f.id} className="flex items-center gap-2 text-sm">
                  <span className="flex-1 text-ink-soft">
                    {new Date(f.started_at).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}
                  </span>
                  <span className="text-ink tabular-nums">{hoursText(Date.parse(f.ended_at!) - Date.parse(f.started_at))}</span>
                  <button
                    type="button"
                    aria-label="Delete this fast"
                    onClick={() => change.mutate(() => apiDelete(`/api/v1/fasting/${f.id}`))}
                    className="flex h-10 w-8 cursor-pointer items-center justify-center text-ink-muted hover:text-danger"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Modal>
    </Card>
  );
}
