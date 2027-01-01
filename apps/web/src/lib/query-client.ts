import { QueryClient } from "@tanstack/react-query";
import { OfflineError } from "./offline/connection";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 20_000,
      retry: (count, err) => count < 1 && !(err instanceof OfflineError),
      // The app answers from the device while offline, so nothing may be paused
      networkMode: "always",
    },
    mutations: { networkMode: "always" },
  },
});
