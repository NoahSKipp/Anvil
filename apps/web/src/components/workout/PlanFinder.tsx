import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Check, ChevronDown, RefreshCw } from "lucide-react";
import { MUSCLE_GROUP_LABELS, type MuscleGroup } from "@anvil/shared";
import { apiDelete, apiGet, apiPost } from "../../lib/api";
import { useBackHandler } from "../../lib/back-navigation";
import { useToday } from "../../lib/local-day";
import { KIT, KIT_PRESETS, PLANS, fillPlan, kitPhrase, rankPlans, repsText, routineBody, weeklySets, type FilledDay, type FilledPlan, type KitId, type Wish } from "../../lib/plans";
import { defaultRotation } from "../../lib/rotation";
import type { Exercise, Routine, RoutineFolder } from "../../lib/types";
import { useAuthStore } from "../../stores/auth-store";
import { Button, Modal, Skeleton, Toggle, cn, useToast } from "../ui/primitives";
import { ExerciseDetailModal } from "./ExerciseDetailModal";
import { ExerciseThumbnail } from "./ExerciseMedia";
import { MuscleMap } from "./MuscleMap";

const WISH_KEY = "anvil_plan_wish";
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const FIRST = 5;

const GOALS = [["muscle", "build muscle"], ["strength", "get stronger"], ["fit", "stay fit"]] as const;
const LEVELS = [[0, "I'm just starting"], [1, "I know the basics"], [2, "I've lifted for years"]] as const;

function loadWish(): Wish {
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

const minutesText = ([lo, hi]: [number, number]) => (hi - lo < 10 ? `about ${hi} min` : `${lo} to ${hi} min`);

/** Ready-made plans that fill themselves with exercises for the equipment the user has. */
export function PlanFinder({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [wish, setWish] = useState(loadWish);
  const [picked, setPicked] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const change = (patch: Partial<Wish>) => {
    const next = { ...wish, ...patch };
    setWish(next);
    try {
      localStorage.setItem(WISH_KEY, JSON.stringify(next));
    } catch {
      // the answers hold until the app closes
    }
  };
  const close = (o: boolean) => {
    if (!o) {
      setPicked(null);
      setAll(false);
    }
    onOpenChange(o);
  };

  const { data, error, refetch } = useQuery({
    queryKey: ["exercises", "", ""],
    queryFn: () => apiGet<{ exercises: Exercise[] }>("/api/v1/exercises?"),
    enabled: open,
  });
  const bySlug = useMemo(() => new Map((data?.exercises ?? []).filter((e) => !e.is_custom).map((e) => [e.slug, e])), [data]);
  const ranked = useMemo(() => (bySlug.size ? rankPlans(bySlug, wish) : []), [bySlug, wish]);
  const shown = all ? ranked : ranked.slice(0, FIRST);

  return (
    <Modal open={open} onOpenChange={close} title="Find a plan" fullScreenMobile hideHeader={picked !== null} maxWidth="sm:max-w-xl" bodyClassName={picked ? "p-0 sm:p-0" : undefined}>
      {picked ? (
        <PlanView key={picked} planId={picked} bySlug={bySlug} kit={wish.kit} onBack={() => setPicked(null)} onDone={() => close(false)} />
      ) : (
        <div className="space-y-5">
          <WishSentence wish={wish} onChange={change} />
          {error && !data ? (
            <div className="space-y-3 rounded-xl bg-well p-4 text-sm text-ink-soft">
              <p>The plans need your exercise list, and it couldn't be loaded.</p>
              <Button variant="secondary" onClick={() => void refetch()}>
                Try again
              </Button>
            </div>
          ) : !data ? (
            <div className="space-y-3">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-44 rounded-2xl" />
              ))}
            </div>
          ) : (
            <div className="space-y-3">
              {shown.map((f, i) => (
                <PlanCard key={f.plan.id} filled={f} best={i === 0} onOpen={() => setPicked(f.plan.id)} />
              ))}
              {!all && ranked.length > FIRST && (
                <Button variant="secondary" className="w-full" onClick={() => setAll(true)}>
                  Show {ranked.length - FIRST} more plans
                </Button>
              )}
              {(all || ranked.length <= FIRST) && ranked.length < PLANS.length && (
                <p className="text-center text-xs text-ink-muted">
                  {PLANS.length - ranked.length === 1 ? "1 more plan needs" : `${PLANS.length - ranked.length} more plans need`} other equipment.
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

/** The filters as one sentence the user finishes. */
function WishSentence({ wish, onChange }: { wish: Wish; onChange: (patch: Partial<Wish>) => void }) {
  const [kitOpen, setKitOpen] = useState(false);
  const blank = "inline-flex max-w-full items-center gap-0.5 border-b-2 border-ink/35 text-ink hover:border-ink cursor-pointer";
  const pick = (label: string, text: string, value: string | number, options: readonly (readonly [string | number, string])[], set: (v: string) => void) => (
    <span className={cn(blank, "relative focus-within:border-ink")}>
      <span aria-hidden="true">{text}</span>
      <ChevronDown className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
      <select aria-label={label} value={value} onChange={(e) => set(e.target.value)} className="absolute -inset-y-1 inset-x-0 cursor-pointer opacity-0">
        {options.map(([v, t]) => (
          <option key={v} value={v}>
            {t}
          </option>
        ))}
      </select>
    </span>
  );
  const days = [2, 3, 4, 5, 6].map((n) => [n, `${n} days`] as const);
  return (
    <div>
      <p className="font-display text-2xl font-semibold leading-[1.55] text-ink-muted">
        I train {pick("Days a week", `${wish.days} days`, wish.days, days, (v) => onChange({ days: Number(v) }))} a week to{" "}
        {pick("Goal", GOALS.find(([g]) => g === wish.goal)![1], wish.goal, GOALS, (v) => onChange({ goal: v as Wish["goal"] }))} with{" "}
        <button type="button" aria-expanded={kitOpen} aria-label={`Equipment: ${kitPhrase(wish.kit)}`} onClick={() => setKitOpen((o) => !o)} className={blank}>
          {kitPhrase(wish.kit)}
          <ChevronDown className={cn("h-4 w-4 shrink-0 text-ink-muted transition-transform", kitOpen && "rotate-180")} />
        </button>
        . {pick("Experience", LEVELS.find(([l]) => l === wish.level)![1], wish.level, LEVELS, (v) => onChange({ level: Number(v) as Wish["level"] }))}.
      </p>
      {kitOpen && (
        <div className="mt-4 space-y-3 rounded-2xl bg-well p-4">
          <div className="grid grid-cols-2 gap-2">
            {KIT_PRESETS.map((p) => (
              <Button key={p.id} variant="secondary" size="sm" className="h-10" onClick={() => onChange({ kit: p.kit })}>
                {p.label}
              </Button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-x-3">
            {KIT.map((k) => {
              const on = wish.kit.includes(k.id);
              return (
                <button
                  key={k.id}
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  onClick={() => onChange({ kit: KIT.map((x) => x.id).filter((id) => (id === k.id ? !on : wish.kit.includes(id))) as KitId[] })}
                  className={cn("flex min-h-11 items-center gap-2.5 text-left text-sm cursor-pointer", on ? "text-ink" : "text-ink-muted")}
                >
                  <span className={cn("flex h-5 w-5 shrink-0 items-center justify-center rounded", on ? "bg-primary text-on-primary" : "bg-raised")}>
                    {on && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                  </span>
                  {k.label}
                </button>
              );
            })}
          </div>
          <Button className="w-full" onClick={() => setKitOpen(false)}>
            Done
          </Button>
        </div>
      )}
    </div>
  );
}

/** Monday to Sunday at a glance; a taller block is a day with more sets. */
function WeekStrip({ filled, active, onPick }: { filled: FilledPlan; active?: number; onPick?: (day: number) => void }) {
  const most = Math.max(...filled.days.map((d) => d.sets));
  return (
    <div className="grid grid-cols-7 gap-1">
      {filled.plan.week.map((w, i) => {
        const day = w === null ? null : filled.days[w];
        const on = active === undefined || active === w;
        const inner = (
          <>
            <span className="flex h-14 w-full items-end">
              {day ? (
                <span
                  className={cn(
                    "flex w-full items-end justify-center rounded-md pb-1 font-display text-sm font-semibold leading-none transition-colors",
                    on ? "bg-ink text-canvas" : "bg-raised-hover text-ink-soft"
                  )}
                  style={{ height: `${Math.round(45 + (day.sets / most) * 55)}%` }}
                >
                  {day.short}
                </span>
              ) : (
                <span className="h-1 w-full rounded-full bg-ink/15" />
              )}
            </span>
            <span className="text-xs text-ink-muted">{WEEKDAYS[i]}</span>
          </>
        );
        const shape = "flex flex-col items-center gap-1.5 min-w-0";
        return day && onPick ? (
          <button key={i} type="button" aria-pressed={on} aria-label={`${WEEKDAYS[i]}: ${day.name}`} onClick={() => onPick(w!)} className={cn(shape, "cursor-pointer")}>
            {inner}
          </button>
        ) : (
          <div key={i} className={shape}>
            {inner}
          </div>
        );
      })}
    </div>
  );
}

function PlanCard({ filled, best, onOpen }: { filled: FilledPlan; best: boolean; onOpen: () => void }) {
  const { plan, perWeek, minutes, missing } = filled;
  return (
    <button type="button" onClick={onOpen} className="block w-full rounded-2xl bg-canvas p-4 text-left transition-colors hover:bg-raised cursor-pointer">
      {best && <div className="mb-1 text-xs font-semibold text-ink-soft">Closest to what you asked for</div>}
      <div className="font-display text-3xl font-bold leading-none text-ink">{plan.name}</div>
      <div className="mt-1.5 text-sm text-ink-muted">{plan.split}</div>
      <div className="mt-3">
        <WeekStrip filled={filled} />
      </div>
      <div className="mt-3 text-sm text-ink-soft tabular-nums">
        {perWeek} days, {minutesText(minutes)}
        {missing > 0 && <span className="text-ink-muted">, {missing === 1 ? "1 exercise" : `${missing} exercises`} left out</span>}
      </div>
    </button>
  );
}

function PlanView({ planId, bySlug, kit, onBack, onDone }: { planId: string; bySlug: Map<string, Exercise>; kit: KitId[]; onBack: () => void; onDone: () => void }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const updatePreferences = useAuthStore((s) => s.updatePreferences);
  const [swaps, setSwaps] = useState<Record<string, string>>({});
  const [day, setDay] = useState(0);
  const [swapping, setSwapping] = useState<number | null>(null);
  const [look, setLook] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const hadRotation = Boolean(user?.routine_rotation);
  const [rotate, setRotate] = useState(!hadRotation);
  useBackHandler(true, () => {
    onBack();
    return true;
  });

  const plan = PLANS.find((p) => p.id === planId)!;
  const filled = useMemo(() => fillPlan(plan, bySlug, new Set(kit), swaps), [plan, bySlug, kit, swaps]);
  const muscles = useMemo(() => weeklySets(filled), [filled]);
  const top = (Object.entries(muscles) as [MuscleGroup, number][]).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const date = useToday();
  const today = filled.days[day];

  const addPlan = async () => {
    setBusy(true);
    const made: string[] = [];
    let folderId = "";
    try {
      const { folders } = await apiGet<{ folders: RoutineFolder[] }>("/api/v1/routine-folders");
      let name = plan.name;
      for (let n = 2; folders.some((f) => f.name === name); n++) name = `${plan.name} ${n}`;
      folderId = (await apiPost<{ folder: RoutineFolder }>("/api/v1/routine-folders", { name })).folder.id;
      for (const [i, d] of filled.days.entries()) {
        made.push((await apiPost<{ routine: Routine }>("/api/v1/routines", routineBody(d, d.name, folderId, i))).routine.id);
      }
    } catch (err) {
      // Half a plan helps nobody
      await Promise.allSettled([...made.map((id) => apiDelete(`/api/v1/routines/${id}`)), ...(folderId ? [apiDelete(`/api/v1/routine-folders/${folderId}`)] : [])]);
      toast(err instanceof Error ? err.message : "Could not add the plan", "error");
      setBusy(false);
      return;
    }
    let rotated = false;
    if (rotate) {
      try {
        const base = defaultRotation([], date);
        await updatePreferences({ routine_rotation: { ...base, slots: plan.week.map((w) => ({ routine_id: w === null ? null : made[w] })) } });
        rotated = true;
      } catch {
        toast("The plan is added, but it couldn't be set as your rotation", "error");
      }
    }
    await Promise.all([qc.invalidateQueries({ queryKey: ["routine-folders"] }), qc.invalidateQueries({ queryKey: ["routines"] })]);
    toast(rotated ? `${plan.name} added. First up: ${filled.days[plan.week[0]!].name}` : `${plan.name} added to your routines`, "success");
    setBusy(false);
    onDone();
  };

  const addDay = async (d: FilledDay) => {
    setBusy(true);
    try {
      await apiPost("/api/v1/routines", routineBody(d, `${plan.name}: ${d.name}`, null, 0));
      await qc.invalidateQueries({ queryKey: ["routines"] });
      toast(`${d.name} added to your routines`, "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not add the routine", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-full flex-col">
      <div className="flex-1 space-y-6 px-4 pb-6 pt-3 sm:px-5">
        <div>
          <button type="button" onClick={onBack} className="-ml-1 mb-2 flex min-h-11 items-center gap-1.5 text-sm text-ink-muted hover:text-ink cursor-pointer">
            <ArrowLeft className="h-4 w-4" /> All plans
          </button>
          <h2 className="font-display text-5xl font-bold leading-[0.95] text-ink">{plan.name}</h2>
          <div className="mt-2 text-sm font-semibold text-ink-soft tabular-nums">
            {plan.split}, {filled.perWeek} days a week, {minutesText(filled.minutes)}
          </div>
          <p className="mt-2 text-sm text-ink-muted">{plan.about}</p>
        </div>

        <WeekStrip
          filled={filled}
          active={day}
          onPick={(d) => {
            setDay(d);
            setSwapping(null);
          }}
        />

        <section>
          <div className="mb-1 flex items-baseline justify-between gap-3">
            <h3 className="font-display text-2xl font-bold text-ink">{today.name}</h3>
            <span className="text-sm text-ink-muted tabular-nums">
              {today.sets} sets, {today.minutes} min
            </span>
          </div>
          <ul className="divide-y divide-ink/[0.06]">
            {today.items.map((it, i) => {
              const key = `${day}:${it.index}`;
              const paired = it.superset !== null && today.items[i + 1]?.superset === it.superset;
              return (
                <li key={it.index} className="py-2.5">
                  <div className="flex items-center gap-3">
                    <button type="button" onClick={() => setLook(it.exercise.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer">
                      <ExerciseThumbnail name={it.exercise.name} slug={it.exercise.slug} imageUrls={it.exercise.image_urls} className="rounded-lg" />
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-ink">{it.exercise.name}</span>
                        <span className="block text-sm text-ink-muted tabular-nums">
                          {repsText(it)}
                          {paired && ", then straight to the next"}
                        </span>
                      </span>
                    </button>
                    {it.others.length > 0 && (
                      <button
                        type="button"
                        aria-label={`Swap ${it.exercise.name}`}
                        aria-expanded={swapping === it.index}
                        onClick={() => setSwapping(swapping === it.index ? null : it.index)}
                        className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-lg cursor-pointer", swapping === it.index ? "bg-raised text-ink" : "text-ink-muted hover:text-ink")}
                      >
                        <RefreshCw className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  {swapping === it.index && (
                    <div className="mt-2 flex flex-wrap gap-2 pl-14">
                      {it.others.map((o) => (
                        <button
                          key={o.slug}
                          type="button"
                          onClick={() => {
                            setSwaps({ ...swaps, [key]: o.slug });
                            setSwapping(null);
                          }}
                          className="min-h-10 rounded-lg bg-raised px-3 text-left text-sm text-ink hover:bg-raised-hover cursor-pointer"
                        >
                          {o.name}
                        </button>
                      ))}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <button type="button" disabled={busy} onClick={() => void addDay(today)} className="mt-1 min-h-11 text-sm font-semibold text-ink-soft underline decoration-ink/30 underline-offset-4 hover:text-ink cursor-pointer">
            Add only this day
          </button>
          {filled.missing > 0 && (
            <p className="mt-1 text-xs text-ink-muted">
              {filled.missing === 1 ? "1 exercise is" : `${filled.missing} exercises are`} left out of this plan because nothing fits your equipment.
            </p>
          )}
        </section>

        <section>
          <h3 className="font-display text-2xl font-bold text-ink">Your week by muscle</h3>
          <MuscleMap activeMuscles={muscles} frameless hideLegend />
          <ul className="mt-3 grid grid-cols-2 gap-x-5 gap-y-1.5 text-sm">
            {top.map(([m, n]) => (
              <li key={m} className="flex justify-between gap-2">
                <span className="text-ink-soft">{MUSCLE_GROUP_LABELS[m]}</span>
                <span className="text-ink-muted tabular-nums">{Math.round(n)} sets</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="sticky bottom-0 space-y-3 border-t border-ink/[0.08] bg-canvas px-4 py-3 sm:px-5">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0 text-sm text-ink">
            Follow it as my rotation
            <div className="text-xs text-ink-muted">{hadRotation ? "Replaces your current rotation" : "Anvil tells you which day is next"}</div>
          </div>
          <Toggle checked={rotate} onChange={setRotate} ariaLabel="Follow it as my rotation" />
        </div>
        <Button className="w-full" disabled={busy} onClick={() => void addPlan()}>
          {busy ? "Adding…" : `Add ${plan.name}`}
        </Button>
      </div>
      {look && <ExerciseDetailModal exerciseId={look} onClose={() => setLook(null)} />}
    </div>
  );
}
