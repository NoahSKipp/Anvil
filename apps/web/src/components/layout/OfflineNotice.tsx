import { useEffect, useRef, useState } from "react";
import { CheckCircle2, CloudAlert, CloudUpload, RefreshCw, Trash2, WifiOff, X } from "lucide-react";
import { Button, Modal, cn } from "../ui/primitives";
import { checkConnection, useConnection } from "../../lib/offline/connection";
import { removeWaiting, retryRefused, useWaiting } from "../../lib/offline/waiting";
import { sendTrackedNow } from "../../lib/api";

const items = (n: number) => `${n} item${n === 1 ? "" : "s"}`;

/** Small pill below the header while the server can't be reached. Swipe it away, or tap it to see what is waiting. */
export function OfflineNotice() {
  const { offline, dismissed, dismiss } = useConnection();
  const { items: all, sending, sent } = useWaiting();
  const [listOpen, setListOpen] = useState(false);
  const refused = all.filter((i) => i.error).length;
  const waiting = all.length - refused;

  // Short "all sent" after something was sent
  useEffect(() => {
    if (!sent || sending) return;
    const t = setTimeout(() => useWaiting.setState({ sent: 0 }), 3_000);
    return () => clearTimeout(t);
  }, [sent, sending]);

  const start = useRef<{ x: number; y: number } | null>(null);
  const moved = useRef(false);
  const [shift, setShift] = useState({ x: 0, y: 0 });
  const release = () => {
    if (start.current && (Math.abs(shift.x) > 60 || shift.y < -28)) dismiss();
    start.current = null;
    setShift({ x: 0, y: 0 });
  };

  let view: { icon: React.ReactNode; text: string; canDismiss?: boolean } | null = null;
  if (offline) {
    if (!dismissed)
      view = {
        icon: <WifiOff className="h-4 w-4 text-accent" />,
        text: waiting ? `Offline · ${waiting} waiting` : "Offline",
        canDismiss: true,
      };
  } else if (refused) {
    view = { icon: <CloudAlert className="h-4 w-4 text-danger" />, text: `${items(refused)} could not be sent` };
  } else if (sending && waiting) {
    view = { icon: <CloudUpload className="h-4 w-4 animate-pulse text-ink-muted" />, text: `Sending ${items(waiting)}` };
  } else if (sent) {
    view = { icon: <CheckCircle2 className="h-4 w-4 text-success" />, text: `Back online · ${items(sent)} saved` };
  }

  const away = Math.max(Math.abs(shift.x) / 140, -shift.y / 70);

  return (
    <>
      {view && (
        <div
          className="pointer-events-none fixed inset-x-0 z-40 flex justify-center px-4 lg:pl-64"
          style={{ top: "calc(env(safe-area-inset-top, 0px) + 60px)" }}
        >
          <div className="animate-slide-down">
            <div
              role="status"
              onPointerDown={(e) => {
                moved.current = false;
                if (view.canDismiss) start.current = { x: e.clientX, y: e.clientY };
              }}
              onPointerMove={(e) => {
                if (!start.current) return;
                const x = e.clientX - start.current.x;
                const y = Math.min(0, e.clientY - start.current.y);
                if (!moved.current && Math.hypot(x, y) < 6) return;
                if (!moved.current) e.currentTarget.setPointerCapture(e.pointerId);
                moved.current = true;
                setShift({ x, y });
              }}
              onPointerUp={release}
              onPointerCancel={release}
              className={cn(
                "pointer-events-auto flex touch-none select-none items-center rounded-full border border-ink/10 bg-raised text-sm font-semibold text-ink shadow-lg shadow-black/25",
                !moved.current && "transition-[transform,opacity] duration-200"
              )}
              style={{ transform: `translate(${shift.x}px, ${shift.y}px)`, opacity: Math.max(0.15, 1 - away) }}
            >
              <button
                type="button"
                onClick={() => !moved.current && setListOpen(true)}
                className={cn("flex h-10 items-center gap-2 cursor-pointer", view.canDismiss ? "pl-4 pr-1" : "px-4")}
              >
                {view.icon}
                <span className="whitespace-nowrap">{view.text}</span>
              </button>
              {view.canDismiss && (
                <button
                  type="button"
                  onClick={() => !moved.current && dismiss()}
                  aria-label="Hide offline notice"
                  className="flex h-10 w-10 items-center justify-center text-ink-faint hover:text-ink cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <WaitingList open={listOpen} onOpenChange={setListOpen} />
    </>
  );
}

function WaitingList({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const offline = useConnection((s) => s.offline);
  const { items: all, sending } = useWaiting();
  const [trying, setTrying] = useState(false);

  const tryNow = async () => {
    setTrying(true);
    try {
      await retryRefused();
      if (await checkConnection()) await sendTrackedNow();
    } finally {
      setTrying(false);
    }
  };

  return (
    <Modal open={open} onOpenChange={onOpenChange} title={offline ? "You're offline" : "Waiting to be sent"} maxWidth="max-w-sm">
      <p className="text-sm text-ink-soft">
        {offline
          ? "Keep tracking. Food, water, weight and workouts are kept on this device and sent on their own once the server can be reached."
          : all.length
          ? "These are kept on this device until the server has them."
          : "Everything is sent."}
      </p>
      {all.length > 0 && (
        <ul className="mt-4 max-h-[45vh] divide-y divide-ink/[0.06] overflow-y-auto rounded-xl bg-well">
          {all.map((i) => (
            <li key={i.id} className="flex items-center gap-3 px-3.5 py-2.5">
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium text-ink">{i.label}</div>
                <div className={cn("text-xs", i.error ? "text-danger" : "text-ink-muted")}>
                  {i.error ??
                    new Date(i.at).toLocaleString(undefined, { weekday: "short", hour: "2-digit", minute: "2-digit" })}
                </div>
              </div>
              {i.error && (
                <button
                  type="button"
                  onClick={() => void removeWaiting(i)}
                  aria-label={`Remove ${i.label}`}
                  className="flex h-9 w-9 shrink-0 items-center justify-center text-ink-muted hover:text-danger cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {(offline || all.length > 0) && (
        <Button className="mt-4 w-full" variant="secondary" disabled={trying || sending} onClick={() => void tryNow()}>
          <RefreshCw className={cn("h-4 w-4", (trying || sending) && "animate-spin")} /> Try now
        </Button>
      )}
    </Modal>
  );
}
