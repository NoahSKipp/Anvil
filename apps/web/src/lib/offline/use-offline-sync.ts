import { useEffect } from "react";
import type { QueryClient } from "@tanstack/react-query";
import { addDaysIsoDate, todayIsoDate } from "@anvil/shared";
import { accountId, apiGet, sendTrackedNow, whenTrackedSent } from "../api";
import { useActiveWorkoutStore } from "../../stores/active-workout-store";
import { useAuthStore } from "../../stores/auth-store";
import { modeFlags } from "../app-mode";
import { OfflineError, startHeartbeat, useConnection } from "./connection";
import { answerAge, dropOldAnswers } from "./saved-answers";
import { loadWaiting } from "./waiting";

const HALF_DAY_MS = 12 * 60 * 60 * 1000;

/** What tracking needs without a connection, also when its screen was not opened today. */
async function saveForLater(account: string): Promise<void> {
  const { nutrition, workouts } = modeFlags(useAuthStore.getState().user?.app_mode);
  const today = todayIsoDate();
  const wanted = [
    ...(nutrition
      ? [
          // Eaten lately, own foods and favourites: what is most likely needed again
          `/api/v1/nutrition/logs?from=${addDaysIsoDate(today, -20)}&to=${today}`,
          "/api/v1/foods/search?q=&source=custom&remote=false",
          "/api/v1/foods/search?q=&source=all&remote=false",
          "/api/v1/recipes",
          "/api/v1/nutrition/goals",
        ]
      : []),
    ...(workouts ? ["/api/v1/exercises", "/api/v1/routines", "/api/v1/workouts?limit=100"] : []),
  ];
  for (const path of wanted) {
    if ((await answerAge(account, path)) < HALF_DAY_MS) continue;
    try {
      await apiGet(path);
    } catch (err) {
      if (err instanceof OfflineError) return;
    }
  }
}

/** Heartbeat, sending what was tracked offline, and fresh data once the server is back. */
export function useOfflineSync(qc: QueryClient, userId: string | undefined): void {
  useEffect(() => {
    if (!userId) return;
    const account = accountId();
    if (account) void loadWaiting(account).then(() => dropOldAnswers(account));

    whenTrackedSent(() => {
      for (const key of ["nutrition", "body-metrics", "workouts", "analytics", "social-feed", "food-detail"]) {
        void qc.invalidateQueries({ queryKey: [key] });
      }
    });
    const stop = startHeartbeat(() => void sendTrackedNow());
    const unwatch = useConnection.subscribe((s, before) => {
      if (s.offline || !before.offline) return;
      void sendTrackedNow().finally(() => {
        void useAuthStore.getState().refreshUser();
        void useActiveWorkoutStore.getState().hydrateFromServer();
        void qc.invalidateQueries();
      });
    });
    const later = setTimeout(() => {
      if (account && !useConnection.getState().offline) void saveForLater(account);
    }, 5_000);
    return () => {
      whenTrackedSent(null);
      stop();
      unwatch();
      clearTimeout(later);
    };
  }, [qc, userId]);
}
