import { create } from "zustand";

const KEY = "anvil_shared_routine";
const TOKEN = /\/r\/([\w-]{20,40})(?![\w-])/;

/** The code in a link to a shared routine, also when text surrounds it. */
export const routineTokenIn = (text: string): string | null => TOKEN.exec(text)?.[1] ?? null;

/** A link opened in the browser. It is kept while somebody signs in, which can leave the page. */
function fromAddress(): string | null {
  const token = routineTokenIn(window.location.pathname);
  if (!token) return sessionStorage.getItem(KEY);
  sessionStorage.setItem(KEY, token);
  window.history.replaceState(window.history.state, "", "/");
  return token;
}

interface SharedRoutineState {
  token: string | null;
  open: (token: string) => void;
  close: () => void;
}

export const useSharedRoutine = create<SharedRoutineState>()((set) => ({
  token: typeof window === "undefined" ? null : fromAddress(),
  open: (token) => set({ token }),
  close: () => {
    sessionStorage.removeItem(KEY);
    set({ token: null });
  },
}));
