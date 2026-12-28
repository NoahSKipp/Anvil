import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Users } from "lucide-react";
import { MEAL_SLOTS, addDaysIsoDate, type MealSlot } from "@anvil/shared";
import { apiGet } from "../../lib/api";
import { useToday } from "../../lib/local-day";
import { dayName } from "../../lib/viewed-day";
import type { DayNutrition } from "../../lib/types";
import { useAuthStore } from "../../stores/auth-store";
import { UserAvatar } from "../layout/AppShell";
import { Modal, cn } from "../ui/primitives";

interface Macros {
  calories_kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}
interface FriendUser {
  id: string;
  display_name: string;
  username: string | null;
  avatar_url: string | null;
}
interface Overview {
  user: FriendUser;
  target: Macros;
  totals: Macros;
  entry_count: number;
}
interface Detail extends Overview {
  date: string;
  meals: Record<MealSlot, Array<Macros & { name: string; brand: string | null }>>;
}

const SLOT_LABEL: Record<MealSlot, string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
  snacks: "Snacks",
};

const WHO = "You can compare with friends: people you follow who also follow you, and who share their nutrition in Settings → Privacy & Social.";

export function useFriendsNutrition(enabled = true) {
  return useQuery({
    queryKey: ["friends-nutrition"],
    queryFn: () => apiGet<{ friends: Array<Overview & { date: string }> }>("/api/v1/nutrition/friends"),
    enabled,
  });
}

/** One line that opens the comparison, for Nutrition and Home. */
export function CompareCaloriesCard({ date }: { date?: string }) {
  const [open, setOpen] = useState(false);
  const { data } = useFriendsNutrition();
  const list = data?.friends ?? [];
  const names = list.map((f) => f.user.display_name.split(" ")[0]);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-full items-center gap-3 rounded-2xl border border-ink/[0.06] bg-surface px-4 py-3 text-left cursor-pointer hover:border-ink/[0.14] press"
      >
        {list.length > 0 ? (
          <span className="flex shrink-0 -space-x-2">
            {list.slice(0, 3).map((f) => (
              <UserAvatar key={f.user.id} name={f.user.display_name} avatarUrl={f.user.avatar_url} size="sm" />
            ))}
          </span>
        ) : (
          <Users className="h-5 w-5 shrink-0 text-ink-muted" aria-hidden="true" />
        )}
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-ink">Compare calories</span>
          <span className="block truncate text-xs text-ink-muted">
            {names.length === 0
              ? "See your day next to a friend's"
              : names.length <= 2
              ? `With ${names.join(" and ")}`
              : `With ${names[0]}, ${names[1]} and ${names.length - 2} more`}
          </span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-ink-faint" />
      </button>
      <CompareCaloriesModal open={open} date={date} onClose={() => setOpen(false)} />
    </>
  );
}

/** A number of both, each bar measured against the person's own goal: eating more is not winning. */
function Side({ label, unit, mine, theirs }: { label: string; unit: string; mine: [number, number]; theirs: [number, number] }) {
  const half = ([value, goal]: [number, number], own: boolean) => (
    <div className={cn("min-w-0 flex-1", !own && "text-right")}>
      <div className="tabular-nums">
        <span className="font-stat text-2xl font-bold leading-none text-ink">{Math.round(value).toLocaleString()}</span>
        <span className="text-xs text-ink-muted">
          {" "}
          / {Math.round(goal).toLocaleString()} {unit}
        </span>
      </div>
      <div className={cn("mt-1.5 flex h-2 overflow-hidden rounded bg-well", !own && "justify-end")}>
        <div className={own ? "bg-accent" : "bg-ink-soft"} style={{ width: `${goal > 0 ? Math.min(100, (value / goal) * 100) : 0}%` }} />
      </div>
    </div>
  );
  return (
    <div className="space-y-1">
      <div className="text-center text-xs font-semibold text-ink-muted">{label}</div>
      <div className="flex gap-4">
        {half(mine, true)}
        {half(theirs, false)}
      </div>
    </div>
  );
}

export function CompareCaloriesModal({
  open,
  userId,
  date: startDate,
  onClose,
}: {
  open: boolean;
  /** Who to start with; without it the first friend */
  userId?: string | null;
  date?: string;
  onClose: () => void;
}) {
  const today = useToday();
  const me = useAuthStore((s) => s.user);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [pickedDate, setPickedDate] = useState<string | null>(null);
  const start = startDate && startDate < today ? startDate : today;
  const date = pickedDate ?? start;
  const { data: all, isPending: friendsPending, isError: friendsError } = useFriendsNutrition(open);
  const friends = all?.friends ?? [];
  const friendId = pickedId ?? userId ?? friends[0]?.user.id ?? null;
  const { data, isPending, isError } = useQuery({
    queryKey: ["friend-nutrition", friendId, date],
    queryFn: () => apiGet<Detail>(`/api/v1/nutrition/friends/${friendId}?date=${date}`),
    enabled: open && Boolean(friendId),
  });
  const { data: myDays } = useQuery({
    queryKey: ["nutrition", "day", date],
    queryFn: () => apiGet<{ days: DayNutrition[] }>(`/api/v1/nutrition/logs?from=${date}&to=${date}`),
    enabled: open && Boolean(friendId),
  });
  const mine = myDays?.days?.[0];
  const quiet = (text: string) => <div className="py-10 text-center text-sm text-ink-muted leading-relaxed">{text}</div>;

  return (
    <Modal
      open={open}
      onOpenChange={(o) => {
        if (o) return;
        onClose();
        setPickedId(null);
        setPickedDate(null);
      }}
      title="Compare calories"
      maxWidth="max-w-md"
      fullScreenMobile
    >
      {!friendId ? (
        quiet(friendsError ? "Could not load your friends. Try again when you're online." : friendsPending ? "Loading…" : WHO)
      ) : (
        <div className="space-y-4">
          {friends.length > 1 && (
            <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
              {friends.map((f) => (
                <button
                  key={f.user.id}
                  type="button"
                  aria-pressed={f.user.id === friendId}
                  onClick={() => setPickedId(f.user.id)}
                  className={cn(
                    "flex h-11 shrink-0 items-center gap-2 rounded-xl border pl-1.5 pr-3 text-sm font-semibold cursor-pointer",
                    f.user.id === friendId ? "border-ink/40 bg-raised text-ink" : "border-ink/[0.06] bg-well text-ink-muted"
                  )}
                >
                  <UserAvatar name={f.user.display_name} avatarUrl={f.user.avatar_url} size="sm" />
                  {f.user.display_name.split(" ")[0]}
                </button>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between rounded-xl bg-well border border-ink/[0.06] px-2 py-1">
            <button type="button" onClick={() => setPickedDate(addDaysIsoDate(date, -1))} className="flex h-11 w-11 items-center justify-center text-ink-muted hover:text-ink cursor-pointer" aria-label="Previous day">
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="text-sm font-semibold text-ink">{dayName(date, today)}</div>
            <button
              type="button"
              disabled={date >= today}
              onClick={() => setPickedDate(addDaysIsoDate(date, 1))}
              className="flex h-11 w-11 items-center justify-center text-ink-muted hover:text-ink disabled:opacity-30 cursor-pointer"
              aria-label="Next day"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {isError ? (
            quiet("This friend isn't sharing nutrition with you.")
          ) : isPending || !data || !mine ? (
            quiet("Loading…")
          ) : (
            <>
              <div className="rounded-2xl bg-surface border border-ink/[0.06] p-4 space-y-4">
                <div className="flex items-center justify-between gap-4 text-sm font-semibold text-ink">
                  <span className="flex min-w-0 items-center gap-2">
                    <UserAvatar name={me?.display_name ?? "You"} avatarUrl={me?.avatar_url} size="sm" />
                    <span className="truncate">You</span>
                  </span>
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="truncate">{data.user.display_name}</span>
                    <UserAvatar name={data.user.display_name} avatarUrl={data.user.avatar_url} size="sm" />
                  </span>
                </div>
                <Side label="Calories" unit="kcal" mine={[mine.totals.calories_kcal, mine.target.calories_kcal]} theirs={[data.totals.calories_kcal, data.target.calories_kcal]} />
                <Side label="Protein" unit="g" mine={[mine.totals.protein_g, mine.target.protein_g]} theirs={[data.totals.protein_g, data.target.protein_g]} />
                <Side label="Carbs" unit="g" mine={[mine.totals.carbs_g, mine.target.carbs_g]} theirs={[data.totals.carbs_g, data.target.carbs_g]} />
                <Side label="Fat" unit="g" mine={[mine.totals.fat_g, mine.target.fat_g]} theirs={[data.totals.fat_g, data.target.fat_g]} />
                <p className="text-center text-xs text-ink-faint">Each bar shows how much of that person's goal is reached.</p>
              </div>

              <h3 className="text-sm font-semibold text-ink">What {data.user.display_name} ate</h3>
            {data.entry_count === 0 ? (
              <div className="text-center text-xs text-ink-faint py-4">Nothing logged this day.</div>
            ) : (
              MEAL_SLOTS.filter((s) => data.meals[s].length > 0).map((slot) => {
                const items = data.meals[slot];
                const kcal = items.reduce((a, i) => a + i.calories_kcal, 0);
                return (
                  <div key={slot} className="rounded-xl bg-surface overflow-hidden">
                    <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-ink/[0.06]">
                      <span className="text-sm font-semibold text-ink">{SLOT_LABEL[slot]}</span>
                      <span className="text-xs font-mono tabular-nums text-ink-muted">{Math.round(kcal)} kcal</span>
                    </div>
                    <div className="divide-y divide-ink/[0.05]">
                      {items.map((it, i) => (
                        <div key={i} className="flex items-center justify-between gap-3 px-3.5 py-2">
                          <div className="min-w-0">
                            <div className="text-sm text-ink-soft truncate">{it.name}</div>
                            <div className="text-xs font-mono text-ink-faint">
                              P {Math.round(it.protein_g)} · C {Math.round(it.carbs_g)} · F {Math.round(it.fat_g)}
                            </div>
                          </div>
                          <div className={cn("text-sm font-mono tabular-nums shrink-0 text-ink")}>{it.calories_kcal}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })
            )}
            </>
          )}
        </div>
      )}
    </Modal>
  );
}
