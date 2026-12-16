"use client";

import type { RetroRecovery } from "../../../lib/retro-session-state";
import type { RetroPhase } from "shared/retrospective";
import { Button } from "ui/components/button";

type Connection = "connecting" | "connected" | "disconnected";
type Failure = { code: string; message: string };

export function RetroStatus({
  connection,
  pending,
  error,
  retry,
  reconnectAttempt,
  recovery,
  historySaved,
  historyPreferenceSaved,
  historyDisabled,
  expired,
  terminal,
  minutes,
  phase,
}: {
  connection: Connection;
  pending: boolean;
  error: Failure | null;
  retry: () => void;
  reconnectAttempt: number;
  recovery: RetroRecovery;
  historySaved: boolean | null;
  historyPreferenceSaved: boolean | null;
  historyDisabled: boolean;
  expired: boolean;
  terminal: boolean;
  minutes: number | null;
  phase: RetroPhase;
}) {
  const status =
    recovery === "offline"
      ? "Offline · reconnects when online"
      : recovery === "hidden"
        ? "Reconnect paused while this tab is hidden"
        : connection === "connecting"
          ? pending
            ? "Restoring your session…"
            : "Connecting…"
          : connection === "connected"
            ? pending
              ? "Syncing…"
              : "Connected"
            : "Disconnected · changes are disabled";
  const expiring = !expired && minutes !== null && minutes <= 15;

  return (
    <section
      aria-label="Room status"
      className="max-w-xl space-y-1 text-xs text-muted-foreground"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 sm:justify-end">
        <span className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className={`inline-block size-2 rounded-full ${connection === "connected" ? "bg-emerald-500" : "bg-amber-500"}`}
          />
          <output aria-live="polite" aria-atomic="true">
            {status}
          </output>
        </span>
        {phase !== "closed" && (expired || minutes !== null) && (
          <span
            className={
              expired || expiring
                ? "rounded-md border border-amber-500/50 bg-amber-500/10 px-2 py-0.5 font-medium text-foreground"
                : undefined
            }
          >
            {expired ? "Room expired · read-only" : `Expires in ${minutes} min`}
          </span>
        )}
        {connection === "disconnected" && !terminal && (
          <Button size="sm" variant="outline" onClick={retry}>
            Retry connection
          </Button>
        )}
      </div>
      <div aria-live="polite" aria-atomic="false" className="space-y-1">
        {recovery === "scheduled" && (
          <output className="block">
            Automatic reconnect scheduled · attempt {reconnectAttempt}
          </output>
        )}
        {recovery === "connecting" && reconnectAttempt > 0 && (
          <output className="block">
            Automatic reconnect attempt {reconnectAttempt}…
          </output>
        )}
        {recovery === "exhausted" && (
          <output className="block">
            Automatic reconnect paused after six attempts. Retry when your
            connection is available.
          </output>
        )}
        {error && !expired && (
          <p className="text-destructive">{error.message}</p>
        )}
        {expiring && phase !== "closed" && (
          <p className="font-medium text-foreground">
            Finish and close soon to make final exports available.
          </p>
        )}
        {historyPreferenceSaved === false && (
          <p className="text-destructive">
            Could not save your history choice. It applies only to this tab.
          </p>
        )}
        {historySaved === false && !historyDisabled && (
          <p className="text-destructive">
            Could not save this retrospective in your browser.
            {phase === "closed" && " Export the result before you leave."}
          </p>
        )}
      </div>
    </section>
  );
}
