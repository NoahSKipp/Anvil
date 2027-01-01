import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Film, Play, RefreshCw, X } from "lucide-react";
import { formatDuration } from "@anvil/shared";
import { apiGet } from "../../lib/api";
import { resolveApiUrl } from "../../lib/platform";
import type { SocialPost } from "../../lib/types";
import { makeClip, type Clip } from "../../lib/video-clip";
import { useVideoUpload, videoLimits } from "../../lib/video-upload";
import { Button, Modal, Toggle, useToast } from "../ui/primitives";

const short = (seconds: number) => formatDuration(seconds).replace(/^0/, "");

/** A post's video. Nothing but the preview picture is loaded until somebody taps play. */
export function PostVideo({ post, className }: { post: SocialPost; className?: string }) {
  const { toast } = useToast();
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const video = post.video!;

  // Scrolled or swiped away
  useEffect(() => {
    if (!url || !box.current) return;
    const watch = new IntersectionObserver(([e]) => !e.isIntersecting && box.current?.querySelector("video")?.pause());
    watch.observe(box.current);
    return () => watch.disconnect();
  }, [url]);

  const play = async () => {
    setLoading(true);
    try {
      setUrl(resolveApiUrl((await apiGet<{ url: string }>(`/api/v1/social/posts/${post.id}/video`)).url));
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not play the video", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div ref={box} className={className}>
      <div className="relative mx-auto max-h-[32rem] overflow-hidden rounded-xl bg-well" style={{ aspectRatio: `${video.width} / ${video.height}`, maxWidth: `calc(32rem * ${video.width / video.height})` }}>
        {url ? (
          <video
            src={url}
            poster={video.poster}
            autoPlay
            controls
            playsInline
            controlsList="nodownload"
            onError={() => {
              setUrl(null);
              toast("This video can't be played here", "error");
            }}
            className="h-full w-full"
          />
        ) : (
          <button type="button" disabled={loading} onClick={() => void play()} aria-label={`Play video, ${video.seconds} seconds`} className="block h-full w-full cursor-pointer">
            <img src={video.poster} alt="" loading="lazy" className="h-full w-full object-cover" />
            <span className="absolute inset-0 flex items-center justify-center">
              <span className="flex h-16 w-16 items-center justify-center rounded-full bg-black/60 text-white">
                {loading ? <RefreshCw className="h-6 w-6 animate-spin" /> : <Play className="ml-1 h-7 w-7 fill-current" />}
              </span>
            </span>
            <span className="absolute bottom-2 right-2 rounded-md bg-black/60 px-1.5 py-0.5 text-xs font-semibold text-white tabular-nums">{short(video.seconds)}</span>
          </button>
        )}
      </div>
    </div>
  );
}

const useVideoLimits = () => useQuery({ queryKey: ["video-limits"], queryFn: videoLimits, staleTime: 10 * 60_000 });

/** Opens the phone's video picker and then the clip editor. `pick` is null where videos aren't possible. */
export function AddVideo({ onClip, children }: { onClip: (clip: Clip) => void; children: (pick: (() => void) | null) => React.ReactNode }) {
  const { data: limits } = useVideoLimits();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  if (!limits) return <>{children(null)}</>;
  return (
    <>
      <input
        ref={input}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) setFile(f);
        }}
      />
      {children(() => input.current?.click())}
      {file && (
        <ClipModal
          file={file}
          longest={limits.max_seconds}
          maxBytes={limits.max_bytes}
          onClose={() => setFile(null)}
          onDone={(clip) => {
            setFile(null);
            onClip(clip);
          }}
        />
      )}
    </>
  );
}

function ClipModal({ file, longest, maxBytes, onClose, onDone }: { file: File; longest: number; maxBytes: number; onClose: () => void; onDone: (clip: Clip) => void }) {
  const { toast } = useToast();
  const view = useRef<HTMLVideoElement>(null);
  const job = useRef<AbortController | null>(null);
  const [src, setSrc] = useState<string>();
  const [length, setLength] = useState(0);
  const [start, setStart] = useState(0);
  const [sound, setSound] = useState(false);
  const [share, setShare] = useState<number | null>(null);
  const [unreadable, setUnreadable] = useState(false);
  const seconds = Math.min(longest, length - start);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  useEffect(() => () => job.current?.abort(), []);

  const run = async () => {
    const ctl = (job.current = new AbortController());
    view.current?.pause();
    setShare(0);
    try {
      const clip = await makeClip(file, { start, seconds, sound, onProgress: setShare, signal: ctl.signal });
      if (clip.blob.size > maxBytes) throw new Error("The video is still too large. Choose a shorter one.");
      onDone(clip);
    } catch (err) {
      if (!ctl.signal.aborted) {
        setShare(null);
        toast(err instanceof Error ? err.message : "The video could not be prepared", "error");
      }
    }
  };

  return (
    <Modal open onOpenChange={(o) => !o && onClose()} title="Video for your post" maxWidth="max-w-sm">
      <div className="space-y-4">
        {unreadable ? (
          <p className="text-sm text-ink">This phone can't read that video. Try another one.</p>
        ) : (
          <video
            ref={view}
            src={src}
            muted={!sound}
            autoPlay
            playsInline
            onLoadedMetadata={(e) => setLength(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : longest)}
            onTimeUpdate={(e) => {
              if (share === null && e.currentTarget.currentTime > start + seconds) e.currentTarget.currentTime = start;
            }}
            onEnded={(e) => {
              if (share !== null) return;
              e.currentTarget.currentTime = start;
              void e.currentTarget.play().catch(() => {});
            }}
            onError={() => setUnreadable(true)}
            className="max-h-[45vh] w-full rounded-xl bg-well object-contain"
          />
        )}
        {share !== null ? (
          <>
            <div className="h-2 w-full overflow-hidden rounded-sm bg-ink/10">
              <div className="h-full bg-accent" style={{ width: `${share * 100}%` }} />
            </div>
            <p className="text-sm text-ink-muted">Getting it ready takes as long as the clip. Keep Anvil open.</p>
            <Button variant="secondary" className="w-full" onClick={onClose}>
              Cancel
            </Button>
          </>
        ) : (
          <>
            {length > longest + 0.5 && (
              <label className="block text-sm text-ink">
                <span className="flex justify-between">
                  <span>Start of the clip</span>
                  <span className="tabular-nums text-ink-muted">
                    {short(Math.floor(start))} to {short(Math.floor(start + seconds))}
                  </span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={Math.max(0, length - longest)}
                  step={0.5}
                  value={start}
                  onChange={(e) => {
                    const at = Number(e.target.value);
                    setStart(at);
                    if (view.current) view.current.currentTime = at;
                  }}
                  className="mt-2 w-full accent-[var(--color-accent)]"
                />
              </label>
            )}
            <div className="flex items-center justify-between gap-3 text-sm text-ink">
              <span>
                Keep the sound
                <span className="block text-ink-muted">Off also leaves out the gym's music and other people's voices.</span>
              </span>
              <Toggle checked={sound} onChange={setSound} ariaLabel="Keep the sound" />
            </div>
            <Button className="w-full" disabled={unreadable || length <= 0} onClick={() => void run()}>
              Use {short(Math.max(1, Math.round(seconds)))} of this video
            </Button>
          </>
        )}
      </div>
    </Modal>
  );
}

/** How the upload is going, below the header. */
export function VideoUploadNotice() {
  const { state, error, retry, drop } = useVideoUpload();
  const qc = useQueryClient();
  useEffect(() => {
    if (state !== "sent") return;
    for (const key of ["social-feed", "social-post", "social-profile"]) void qc.invalidateQueries({ queryKey: [key] });
    const t = setTimeout(drop, 3000);
    return () => clearTimeout(t);
  }, [state, drop, qc]);
  if (!state) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 z-40 flex justify-center px-4 lg:pl-64" style={{ top: "calc(env(safe-area-inset-top, 0px) + 108px)" }}>
      <div role="status" className="pointer-events-auto flex max-w-full items-center gap-2 rounded-full border border-ink/10 bg-raised py-1 pl-4 pr-1 text-sm font-semibold text-ink shadow-lg shadow-black/25">
        <Film className={`h-4 w-4 shrink-0 ${state === "sending" ? "animate-pulse text-ink-muted" : state === "failed" ? "text-danger" : "text-success"}`} />
        <span className="min-w-0 py-1.5 pr-3">{state === "sending" ? "Sending your video" : state === "sent" ? "Video added to your post" : (error ?? "Video not sent")}</span>
        {state === "failed" && (
          <>
            <Button size="sm" onClick={retry}>
              Try again
            </Button>
            <button type="button" aria-label="Don't send the video" onClick={drop} className="flex h-9 w-9 shrink-0 items-center justify-center text-ink-muted cursor-pointer">
              <X className="h-4 w-4" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
