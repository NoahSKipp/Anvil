import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, ExternalLink } from "lucide-react";
import { ApiError, apiDelete, apiGet, apiPost, apiPut } from "../../lib/api";
import { openAuthPath } from "../../lib/external-auth";
import { isNativeApp } from "../../lib/platform";
import { Button, Card, Input, Label, Skeleton, Toggle, useToast } from "../ui/primitives";

export interface StravaSettings {
  available: boolean;
  connected: boolean;
  enabled: boolean;
  athlete: string | null;
  last_sync: { workout: string; status: string | null; error: string | null; at: string } | null;
  /** Administrators only */
  server: { client_id: string; from_env: boolean; callback_domain: string } | null;
}

/** Null on servers before 0.67. */
export const useStrava = () =>
  useQuery({
    queryKey: ["settings", "strava"],
    queryFn: () =>
      apiGet<StravaSettings>("/api/v1/settings/strava").catch((err) => {
        if (err instanceof ApiError && err.status === 404) return null;
        throw err;
      }),
    staleTime: 60_000,
  });

export function StravaCard() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { data } = useStrava();
  const [busy, setBusy] = useState(false);
  const [id, setId] = useState<string | null>(null);
  const [secret, setSecret] = useState("");

  if (!data) return <Skeleton className="h-48 rounded-2xl" />;

  const run = async (fn: () => Promise<StravaSettings | void>, done?: string) => {
    setBusy(true);
    try {
      const next = await fn();
      if (next) qc.setQueryData(["settings", "strava"], next);
      if (done) toast(done, "success");
      return true;
    } catch (err) {
      toast(err instanceof Error ? err.message : "That didn't work", "error");
      return false;
    } finally {
      setBusy(false);
    }
  };
  const connect = () =>
    run(async () => {
      const platform = isNativeApp() ? "android" : "web";
      await openAuthPath((await apiPost<{ path: string }>("/api/v1/settings/strava/start", { platform })).path);
    });
  const clientId = id ?? data.server?.client_id ?? "";

  return (
    <div className="space-y-4">
      <Card className="space-y-5 p-5">
        <div>
          <h2 className="text-lg font-bold text-ink">Strava</h2>
          <p className="text-sm text-ink-muted">When you finish a workout here, it also appears in your Strava account.</p>
        </div>

        {data.connected ? (
          <>
            <div className="flex items-center justify-between gap-2 rounded-xl bg-raised px-3 py-2.5 text-sm text-ink">
              <span className="flex min-w-0 items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
                <span className="truncate">{data.athlete ? `Connected as ${data.athlete}` : "Connected"}</span>
              </span>
              <Button
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() => void run(() => apiDelete<StravaSettings>("/api/v1/settings/strava"), "Strava is disconnected")}
              >
                Disconnect
              </Button>
            </div>
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-semibold text-ink">Send finished workouts to Strava</div>
                <div className="text-xs text-ink-muted">Workouts you keep private stay here. You can also send single ones from History.</div>
              </div>
              <Toggle
                checked={data.enabled}
                disabled={busy}
                onChange={(enabled) => void run(() => apiPut<StravaSettings>("/api/v1/settings/strava", { enabled }))}
                ariaLabel="Send finished workouts to Strava"
              />
            </div>
          </>
        ) : data.available ? (
          <Button className="w-full" disabled={busy} onClick={() => void connect()}>
            Connect with Strava
          </Button>
        ) : (
          <p className="text-sm text-ink-muted">Add the keys below to turn this on for your server.</p>
        )}

        {data.last_sync && (
          <div className={`rounded-xl p-3 text-xs leading-relaxed ${data.last_sync.status === "failed" ? "bg-danger/10 text-danger" : "bg-raised text-ink-muted"}`}>
            <p className="font-semibold text-ink">
              Last workout: {data.last_sync.workout}, {data.last_sync.status === "failed" ? "not sent" : data.last_sync.status === "sending" ? "being sent" : "sent"}
            </p>
            <p>{new Date(data.last_sync.at).toLocaleString()}</p>
            {data.last_sync.error && <p className="mt-1 break-words">{data.last_sync.error}</p>}
          </div>
        )}

        <p className="text-xs leading-relaxed text-ink-muted">
          Strava gets the title, your description, when it started, how long it took, and your exercises with their sets. Notes,
          photos, videos and heart rate stay in Anvil, and Anvil reads nothing from your Strava account. Who sees the activity
          there depends on your Strava settings. Later changes to a workout are sent too, but deleting it here does not delete it
          on Strava.
        </p>
      </Card>

      {data.server && (
        <Card className="space-y-3 p-5">
          <div>
            <h3 className="text-base font-semibold text-ink">Keys for this server</h3>
            <p className="text-xs leading-relaxed text-ink-muted">
              Only administrators see this. Create an API application on Strava and enter{" "}
              <code className="break-all rounded bg-well px-1.5 py-0.5 text-ink">{data.server.callback_domain}</code> as its
              "Authorization Callback Domain". Strava asks for a paid subscription on the account that creates it. At first only
              that account can connect; Strava can raise the number of people later.
            </p>
          </div>
          <a href="https://www.strava.com/settings/api" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-ink underline">
            Open strava.com/settings/api <ExternalLink className="h-3 w-3" />
          </a>
          <div>
            <Label>Client ID</Label>
            <Input value={clientId} inputMode="numeric" autoComplete="off" onChange={(e) => setId(e.target.value)} />
          </div>
          <div>
            <Label>Client secret</Label>
            <Input
              type="password"
              autoComplete="off"
              value={secret}
              onChange={(e) => setSecret(e.target.value)}
              placeholder={data.available ? "Saved, enter a new one to replace it" : ""}
            />
          </div>
          <div className="flex gap-2">
            <Button
              size="sm"
              disabled={busy || !clientId.trim() || !secret.trim()}
              onClick={() =>
                void run(() => apiPut<StravaSettings>("/api/v1/settings/strava/keys", { client_id: clientId, client_secret: secret }), "Strava keys saved").then((ok) => {
                  if (!ok) return;
                  setId(null);
                  setSecret("");
                })
              }
            >
              Save keys
            </Button>
            {data.available && !data.server.from_env && (
              <Button
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() => void run(() => apiPut<StravaSettings>("/api/v1/settings/strava/keys", { clear: true }), "Strava keys removed").then(() => setId(null))}
              >
                Remove keys
              </Button>
            )}
          </div>
          {data.server.from_env && <p className="text-xs text-ink-muted">These keys come from the server's environment variables.</p>}
        </Card>
      )}
    </div>
  );
}
