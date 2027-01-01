import { create } from "zustand";
import { apiGet, apiRequest } from "./api";
import { canMakeClips, type Clip } from "./video-clip";

export interface VideoLimits {
  enabled: boolean;
  max_bytes: number;
  max_seconds: number;
}

/** What the server allows; nothing on servers before 0.67. */
export const videoLimits = async (): Promise<VideoLimits | null> => {
  if (!canMakeClips()) return null;
  const limits = await apiGet<VideoLimits>("/api/v1/social/video-limits").catch(() => null);
  return limits?.enabled ? limits : null;
};

interface VideoUploadState {
  postId: string | null;
  clip: Clip | null;
  state: "sending" | "failed" | "sent" | null;
  error: string | null;
  send: (postId: string, clip: Clip) => Promise<void>;
  retry: () => void;
  drop: () => void;
}

/** Sends a clip to its post while the person goes on using the app. */
export const useVideoUpload = create<VideoUploadState>()((set, get) => ({
  postId: null,
  clip: null,
  state: null,
  error: null,
  send: async (postId, clip) => {
    set({ postId, clip, state: "sending", error: null });
    const form = new FormData();
    form.append("seconds", String(clip.seconds));
    form.append("width", String(clip.width));
    form.append("height", String(clip.height));
    form.append("poster", clip.poster);
    form.append("file", clip.blob, clip.blob.type === "video/mp4" ? "clip.mp4" : "clip.webm");
    try {
      await apiRequest(`/api/v1/social/posts/${postId}/video`, { method: "POST", body: form });
      if (get().clip === clip) set({ postId: null, clip: null, state: "sent" });
    } catch (err) {
      if (get().clip === clip) set({ state: "failed", error: err instanceof Error ? err.message : "The video was not sent." });
    }
  },
  retry: () => {
    const { postId, clip } = get();
    if (postId && clip) void get().send(postId, clip);
  },
  drop: () => set({ postId: null, clip: null, state: null, error: null }),
}));
