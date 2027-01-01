import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronRight, FileAudio, Play, Smartphone, Square } from "lucide-react";
import { HAS_PHONE_SOUNDS, chooseSound, pickPhoneSound, playRestSound, playSamples, readSound, restSoundName, saveOwnSound, stopSound, useRestSound } from "../../lib/rest-sound";
import { BUILT_IN, MAX_FILE_MB, MAX_SECONDS, SOUND_RATE, cutSound, loudness } from "../../lib/sound-data";
import { Button, Modal, cn, useToast } from "../ui/primitives";

/** Row that shows the chosen sound and opens the list. */
export function RestSoundPicker({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const sound = useRestSound();
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn("flex min-h-11 w-full items-center justify-between gap-3 text-left cursor-pointer", className)}
      >
        <span className="text-sm text-ink-soft">Sound</span>
        <span className="flex min-w-0 items-center gap-1 text-sm font-semibold text-ink">
          <span className="truncate">{restSoundName(sound)}</span>
          <ChevronRight className="h-4 w-4 shrink-0 text-ink-muted" />
        </span>
      </button>
      <Modal open={open} onOpenChange={setOpen} title="Rest timer sound" maxWidth="max-w-md">
        <SoundList />
      </Modal>
    </>
  );
}

function SoundList() {
  const { toast } = useToast();
  const sound = useRestSound();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [long, setLong] = useState<{ name: string; samples: Float32Array } | null>(null);
  useEffect(() => stopSound, []);

  const use = async (name: string, file: Blob) => {
    const samples = await readSound(file);
    if (samples.length > MAX_SECONDS * SOUND_RATE) return setLong({ name, samples });
    await saveOwnSound(name, samples);
    void playRestSound();
  };
  const run = async (work: () => Promise<void>) => {
    stopSound();
    setBusy(true);
    try {
      await work();
    } catch (err) {
      toast(err instanceof Error && err.message ? err.message : "Could not use that sound", "error");
    } finally {
      setBusy(false);
    }
  };

  if (long) {
    return (
      <PieceChooser
        {...long}
        onCancel={() => setLong(null)}
        onDone={(piece) =>
          void run(async () => {
            await saveOwnSound(long.name, piece);
            setLong(null);
          })
        }
      />
    );
  }

  const rows = [...BUILT_IN.map(({ id, name }) => ({ id, name })), ...(sound.own ? [sound.own] : [])];
  return (
    <div className="space-y-4">
      <div role="radiogroup" aria-label="Rest timer sound" className="divide-y divide-ink/[0.06] rounded-xl bg-well">
        {rows.map((r) => (
          <button
            key={r.id}
            type="button"
            role="radio"
            aria-checked={r.id === sound.id}
            onClick={() => {
              chooseSound(r.id);
              void playRestSound(r.id);
            }}
            className="flex h-12 w-full items-center justify-between gap-3 px-4 text-left text-sm font-medium text-ink cursor-pointer"
          >
            <span className="truncate">{r.name}</span>
            {r.id === sound.id && <Check className="h-4 w-4 shrink-0 text-accent" />}
          </button>
        ))}
      </div>
      <input
        ref={input}
        type="file"
        accept="audio/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void run(() => use(file.name.replace(/\.[^.]+$/, "") || "My sound", file));
        }}
      />
      <div className={cn("grid gap-2", HAS_PHONE_SOUNDS && "grid-cols-2")}>
        {HAS_PHONE_SOUNDS && (
          <Button
            type="button"
            variant="secondary"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                const picked = await pickPhoneSound();
                if (picked) await use(picked.name, picked.file);
              })
            }
          >
            <Smartphone className="h-4 w-4" /> Phone sounds
          </Button>
        )}
        <Button type="button" variant="secondary" disabled={busy} onClick={() => input.current?.click()}>
          <FileAudio className="h-4 w-4" /> {busy ? "Opening…" : "Audio file"}
        </Button>
      </div>
      <p className="text-xs text-ink-muted">
        Files up to {MAX_FILE_MB} MB. Up to {MAX_SECONDS} seconds are played, and you choose which part. Saved on this device only.
      </p>
    </div>
  );
}

const BARS = 72;
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** For longer recordings: which ten seconds to keep. */
function PieceChooser({ name, samples, onCancel, onDone }: { name: string; samples: Float32Array; onCancel: () => void; onDone: (piece: Float32Array) => void }) {
  const total = samples.length / SOUND_RATE;
  const [start, setStart] = useState(0);
  const [on, setOn] = useState(false);
  const bars = useMemo(() => loudness(samples, BARS), [samples]);
  const stop = () => {
    stopSound();
    setOn(false);
  };
  return (
    <div className="space-y-4">
      <div>
        <div className="truncate text-sm font-semibold text-ink">{name}</div>
        <p className="text-xs text-ink-muted">Choose the {MAX_SECONDS} seconds to play.</p>
      </div>
      <div className="rounded-xl bg-well p-3">
        <div className="flex h-16 items-center gap-px" aria-hidden="true">
          {bars.map((b, i) => {
            const at = ((i + 0.5) / BARS) * total;
            return <span key={i} className={cn("flex-1 rounded-full", at >= start && at <= start + MAX_SECONDS ? "bg-accent" : "bg-ink/20")} style={{ height: `${Math.max(6, b * 100)}%` }} />;
          })}
        </div>
        <input
          type="range"
          aria-label="Start of the sound"
          aria-valuetext={clock(start)}
          min={0}
          max={total - MAX_SECONDS}
          step={0.1}
          value={start}
          onChange={(e) => {
            stop();
            setStart(Number(e.target.value));
          }}
          className="h-9 w-full cursor-pointer accent-accent"
        />
        <div className="flex justify-between text-xs tabular-nums text-ink-muted">
          <span>
            {clock(start)} to {clock(start + MAX_SECONDS)}
          </span>
          <span>{clock(total)}</span>
        </div>
      </div>
      <Button
        type="button"
        variant="secondary"
        className="w-full"
        onClick={() => {
          if (on) return stop();
          setOn(true);
          playSamples(cutSound(samples, start), () => setOn(false));
        }}
      >
        {on ? <Square className="h-4 w-4" /> : <Play className="h-4 w-4" />} {on ? "Stop" : "Listen"}
      </Button>
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="secondary" onClick={() => { stop(); onCancel(); }}>
          Back
        </Button>
        <Button type="button" onClick={() => { stop(); onDone(cutSound(samples, start)); }}>
          Use this part
        </Button>
      </div>
    </div>
  );
}
