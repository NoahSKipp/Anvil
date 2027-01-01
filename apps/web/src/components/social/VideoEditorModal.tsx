import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { SHORTEST, firstRange, moveEnd, slide, stripSpan, type Range } from "../../lib/clip-range";
import { cutTransform } from "../../lib/crop";
import { closeVideo, makeClip, openVideo, seekTo, type Clip } from "../../lib/video-clip";
import { CropControls, CropStage, framed, startFraming, type Framing } from "../ui/crop-stage";
import { Button, Modal, Toggle, cn, useToast } from "../ui/primitives";

/** What was chosen, so the same video can be changed again. */
export interface VideoEdit {
  range: Range;
  framing: Framing;
  sound: boolean;
}

const PICTURES = 8;
const clock = (seconds: number) => {
  const tenths = Math.round(seconds * 10);
  return `${Math.floor(tenths / 600)}:${((tenths % 600) / 10).toFixed(1).padStart(4, "0")}`;
};

/** Cut a video to length, choose the part of the picture, and get it ready for a post. */
export function VideoEditorModal({
  file,
  before,
  longest,
  maxBytes,
  onClose,
  onDone,
}: {
  file: File;
  before: VideoEdit | null;
  longest: number;
  maxBytes: number;
  onClose: () => void;
  onDone: (clip: Clip, used: VideoEdit) => void;
}) {
  const { toast } = useToast();
  const [video, setVideo] = useState<HTMLVideoElement | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [range, setRange] = useState<Range>(before?.range ?? { start: 0, end: 1 });
  const [framing, setFraming] = useState<Framing>(before?.framing ?? startFraming({ w: 1, h: 1 }));
  const [sound, setSound] = useState(before?.sound ?? false);
  const [playing, setPlaying] = useState(false);
  const [share, setShare] = useState<number | null>(null);
  const frame = useRef<HTMLCanvasElement>(null);
  const playhead = useRef<HTMLDivElement>(null);
  const job = useRef<AbortController | null>(null);
  const now = useRef({ range, framing });
  now.current = { range, framing };
  const first = useRef(before);

  const length = video?.duration ?? 0;
  const size = video && { w: video.videoWidth, h: video.videoHeight };
  const seconds = range.end - range.start;

  useEffect(() => {
    const url = URL.createObjectURL(file);
    let opened: HTMLVideoElement | null = null;
    let stale = false;
    openVideo(url, true).then(
      async (v) => {
        opened = v;
        if (stale) return closeVideo(v);
        const from = first.current?.range ?? firstRange(v.duration, longest);
        await seekTo(v, from.start).catch(() => {});
        if (stale) return;
        setRange(from);
        if (!first.current) setFraming(startFraming({ w: v.videoWidth, h: v.videoHeight }));
        setVideo(v);
      },
      (err: Error) => !stale && setProblem(err.message)
    );
    return () => {
      stale = true;
      job.current?.abort();
      if (opened) closeVideo(opened);
      URL.revokeObjectURL(url);
    };
  }, [file, longest]);

  // The preview is drawn like the finished clip, so what is shown is what gets posted
  useEffect(() => {
    if (!video) return;
    let id = 0;
    const draw = () => {
      const { range: r, framing: f } = now.current;
      if (!video.paused && (video.currentTime >= r.end || video.currentTime < r.start - 0.3)) video.currentTime = r.start;
      if (video.ended) {
        video.currentTime = r.start;
        void video.play().catch(() => setPlaying(false));
      }
      const canvas = frame.current;
      const ctx = canvas?.getContext("2d");
      if (canvas && ctx && video.readyState >= 2) {
        const s = { w: video.videoWidth, h: video.videoHeight };
        ctx.setTransform(...cutTransform(s, f, framed(s, f).cut, { w: canvas.width, h: canvas.height }));
        ctx.drawImage(video, 0, 0);
      }
      if (playhead.current) {
        const at = Math.min(1, Math.max(0, (video.currentTime - r.start) / (r.end - r.start)));
        playhead.current.style.left = `${at * 100}%`;
      }
      id = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(id);
  }, [video]);

  useEffect(() => {
    if (video) video.muted = !sound;
  }, [video, sound]);

  const pause = () => {
    video?.pause();
    setPlaying(false);
  };
  const toggle = () => {
    if (!video) return;
    if (playing) return pause();
    setPlaying(true);
    void video.play().catch(() => setPlaying(false));
  };
  /** Shows the picture at the end that is being moved. */
  const change = (next: Range, show: number) => {
    pause();
    setRange(next);
    if (video) video.currentTime = Math.max(0.001, Math.min(show, length - 0.05));
  };

  const run = async () => {
    if (!size) return;
    const ctl = (job.current = new AbortController());
    pause();
    setShare(0);
    try {
      const clip = await makeClip(file, { start: range.start, seconds, sound, layout: framing, cut: framed(size, framing).cut, onProgress: setShare, signal: ctl.signal });
      if (clip.blob.size > maxBytes) throw new Error("The video is still too large. Choose a shorter part.");
      onDone(clip, { range, framing, sound });
    } catch (err) {
      if (!ctl.signal.aborted) toast(err instanceof Error ? err.message : "The video could not be prepared", "error");
    } finally {
      setShare(null);
    }
  };

  return (
    <Modal open onOpenChange={(o) => !o && onClose()} title="Edit video" maxWidth="max-w-md" fullScreenMobile>
      {problem ? (
        <p className="text-sm text-ink">{problem}</p>
      ) : (
        <div className="space-y-4">
          <CropStage size={size} framing={framing} onChange={setFraming} canvasRef={frame} label="Your video as it will look" disabled={share !== null} height={36}>
            {share === null && (
              <button
                type="button"
                onClick={toggle}
                aria-label={playing ? "Pause" : "Play"}
                className="absolute bottom-2 left-2 flex h-11 w-11 items-center justify-center rounded-full bg-black/60 text-white cursor-pointer"
              >
                {playing ? <Pause className="h-5 w-5 fill-current" /> : <Play className="ml-0.5 h-5 w-5 fill-current" />}
              </button>
            )}
          </CropStage>

          {share !== null ? (
            <>
              <div className="h-2 w-full overflow-hidden rounded-sm bg-ink/10">
                <div className="h-full bg-accent" style={{ width: `${share * 100}%` }} />
              </div>
              <p className="text-sm text-ink-muted">Getting it ready takes as long as the clip. Keep Anvil open.</p>
              <Button variant="secondary" className="w-full" onClick={() => job.current?.abort()}>
                Stop
              </Button>
            </>
          ) : (
            <>
              {video && <Timeline file={file} length={length} longest={longest} range={range} onChange={change} playhead={playhead} />}
              <CropControls size={size} framing={framing} onChange={setFraming} />
              <div className="flex items-center justify-between gap-3 text-sm text-ink">
                <span>
                  Keep the sound
                  <span className="block text-xs text-ink-muted">Off also leaves out the gym's music and other people's voices.</span>
                </span>
                <Toggle checked={sound} onChange={setSound} ariaLabel="Keep the sound" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Button variant="secondary" onClick={onClose}>
                  Cancel
                </Button>
                <Button disabled={!video} onClick={() => void run()}>
                  Use video
                </Button>
              </div>
            </>
          )}
        </div>
      )}
    </Modal>
  );
}

function Timeline({
  file,
  length,
  longest,
  range,
  onChange,
  playhead,
}: {
  file: File;
  length: number;
  longest: number;
  range: Range;
  onChange: (next: Range, show: number) => void;
  playhead: React.RefObject<HTMLDivElement | null>;
}) {
  const span = stripSpan(length, longest);
  const [from, setFrom] = useState(() => Math.min(Math.max(0, (range.start + range.end - span) / 2), length - span));
  const [pictures, setPictures] = useState<string[]>([]);
  const strip = useRef<HTMLDivElement>(null);
  const held = useRef<{ x: number; range: Range; what: "start" | "end" | "all" } | null>(null);
  const seconds = range.end - range.start;
  const full = length > longest && seconds >= longest - 0.05;

  // Small pictures of the part the strip shows, from a second player so the preview isn't disturbed
  useEffect(() => {
    let stale = false;
    const url = URL.createObjectURL(file);
    const timer = setTimeout(async () => {
      let video: HTMLVideoElement | null = null;
      try {
        video = await openVideo(url, true);
        const c = document.createElement("canvas");
        c.height = 96;
        c.width = Math.max(1, Math.round((96 * video.videoWidth) / video.videoHeight));
        for (let i = 0; i < PICTURES && !stale; i++) {
          await seekTo(video, Math.min(length - 0.05, from + (span * (i + 0.5)) / PICTURES));
          c.getContext("2d")!.drawImage(video, 0, 0, c.width, c.height);
          const picture = c.toDataURL("image/jpeg", 0.6);
          if (!stale) setPictures((p) => Object.assign([...p], { [i]: picture }));
        }
      } catch {
        // The strip works without pictures
      } finally {
        if (video) closeVideo(video);
        URL.revokeObjectURL(url);
      }
    }, 250);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [file, from, span, length]);

  const pct = (t: number) => `${((t - from) / span) * 100}%`;
  const apply = (what: "start" | "end" | "all", r: Range, to: number) => {
    // Nothing leaves the strip while it is being dragged
    const at = Math.min(from + span, Math.max(from, to));
    if (what === "all") {
      const next = slide(r, Math.min(from + span - (r.end - r.start), at), length);
      onChange(next, next.start);
    } else {
      const next = moveEnd(r, what, at, length, longest);
      onChange(next, next[what]);
    }
  };
  const grab = (what: "start" | "end" | "all") => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      held.current = { x: e.clientX, range, what };
    },
    onPointerMove: (e: React.PointerEvent) => {
      const h = held.current;
      if (!h || !strip.current) return;
      const moved = ((e.clientX - h.x) / strip.current.getBoundingClientRect().width) * span;
      apply(h.what, h.range, (h.what === "end" ? h.range.end : h.range.start) + moved);
    },
    onPointerUp: () => (held.current = null),
    onPointerCancel: () => (held.current = null),
  });
  const handle = (what: "start" | "end") => (
    <div
      role="slider"
      tabIndex={0}
      aria-label={what === "start" ? "Start of the clip" : "End of the clip"}
      aria-valuemin={0}
      aria-valuemax={Math.round(length * 10) / 10}
      aria-valuenow={Math.round(range[what] * 10) / 10}
      aria-valuetext={clock(range[what])}
      {...grab(what)}
      onKeyDown={(e) => {
        const by = { ArrowLeft: -0.5, ArrowDown: -0.5, ArrowRight: 0.5, ArrowUp: 0.5 }[e.key];
        if (!by) return;
        e.preventDefault();
        apply(what, range, range[what] + by);
      }}
      // Wider than it looks, for fingers
      className={cn("absolute inset-y-0 z-10 flex w-8 touch-none cursor-ew-resize items-center", what === "start" ? "-left-5 justify-end" : "-right-5 justify-start")}
    >
      <span className={cn("flex h-full w-3 items-center justify-center bg-primary", what === "start" ? "rounded-l-lg" : "rounded-r-lg")}>
        <span className="h-5 w-0.5 rounded-full bg-on-primary/60" />
      </span>
    </div>
  );

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between text-sm tabular-nums">
        <span className="text-ink-muted">
          {clock(range.start)} to {clock(range.end)}
        </span>
        <span className="font-semibold text-ink">{seconds.toFixed(1)} s</span>
      </div>
      <div className="px-3">
        <div ref={strip} className="relative h-14 select-none">
          <div className="absolute inset-0 flex overflow-hidden rounded-md bg-well">
            {Array.from({ length: PICTURES }, (_, i) => (
              <div key={i} className="h-full flex-1 bg-cover bg-center" style={pictures[i] ? { backgroundImage: `url(${pictures[i]})` } : undefined} />
            ))}
          </div>
          <div className="absolute inset-y-0 left-0 rounded-l-md bg-canvas/75" style={{ width: pct(range.start) }} />
          <div className="absolute inset-y-0 right-0 rounded-r-md bg-canvas/75" style={{ left: pct(range.end) }} />
          <div className="absolute inset-y-0" style={{ left: pct(range.start), width: `${(seconds / span) * 100}%` }}>
            <div {...grab("all")} className="absolute inset-0 touch-none cursor-grab border-y-[3px] border-primary active:cursor-grabbing">
              <div ref={playhead} className="absolute inset-y-0 w-0.5 bg-accent" />
            </div>
            {handle("start")}
            {handle("end")}
          </div>
        </div>
      </div>
      {length > span + 0.1 && (
        <label className="block">
          <span className="sr-only">Place in the video</span>
          <input
            type="range"
            min={0}
            max={length - span}
            step={0.5}
            value={from}
            onChange={(e) => {
              const at = Number(e.target.value);
              const next = slide(range, at + (range.start - from), length);
              setFrom(at);
              onChange(next, next.start);
            }}
            className="h-9 w-full cursor-pointer accent-accent"
          />
          <span className="block text-xs text-ink-muted">
            Showing {clock(from)} to {clock(from + span)} of {clock(length)}. Slide to get to another part.
          </span>
        </label>
      )}
      <p className="text-xs text-ink-muted">
        {full
          ? `A clip can be ${longest} seconds at most. Move the frame to choose which part.`
          : length <= SHORTEST
            ? "This video is too short to cut."
            : "Drag the ends to cut it, or the middle to move it."}
      </p>
    </div>
  );
}
