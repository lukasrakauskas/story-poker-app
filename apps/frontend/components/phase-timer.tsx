"use client";

import { useEffect, useId, useState } from "react";
import { Timer } from "lucide-react";
import {
  MAX_PHASE_TIMER_SECONDS,
  type PhaseTimerCommand,
  type PhaseTimerView,
} from "shared/phase-timer";
import { Button } from "ui/components/button";
import { Input } from "ui/components/input";
import { Label } from "ui/components/label";
import { Popover, PopoverContent, PopoverTrigger } from "ui/components/popover";

function useRemainingTime(timer: PhaseTimerView | null | undefined) {
  const [sample, setSample] = useState<{
    timer: PhaseTimerView;
    seconds: number;
  } | null>(null);
  useEffect(() => {
    if (!timer?.running) return;
    // Measure elapsed time from the server's sample on a monotonic clock.
    const receivedAt = performance.now();
    const interval = window.setInterval(() => {
      const remainingMs = Math.max(
        0,
        timer.remainingMs - (performance.now() - receivedAt)
      );
      const seconds = Math.ceil(remainingMs / 1000);
      setSample((previous) =>
        previous?.timer === timer && previous.seconds === seconds
          ? previous
          : { timer, seconds }
      );
      if (remainingMs === 0) window.clearInterval(interval);
    }, 100);
    return () => window.clearInterval(interval);
  }, [timer]);
  return timer && sample?.timer === timer
    ? sample.seconds
    : Math.ceil((timer?.remainingMs ?? 0) / 1000);
}

export function PhaseTimerControl({
  timer,
  moderator,
  compact = false,
  disabled,
  send,
}: {
  timer: PhaseTimerView | null | undefined;
  moderator: boolean;
  compact?: boolean;
  disabled?: boolean;
  send: (command: PhaseTimerCommand) => void;
}) {
  const id = useId();
  const [minutes, setMinutes] = useState("5");
  const seconds = useRemainingTime(timer);
  if (!timer && !moderator) return null;

  const expired = !!timer && seconds === 0;
  const display = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  const controls = timer ? (
    <div className="flex flex-wrap gap-1">
      {!expired && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled}
          onClick={() => send({ action: timer.running ? "pause" : "resume" })}
        >
          {timer.running ? "Pause timer" : "Resume timer"}
        </Button>
      )}
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={disabled}
        onClick={() => send({ action: "reset" })}
      >
        Reset timer
      </Button>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        disabled={disabled}
        onClick={() => send({ action: "clear" })}
      >
        Clear timer
      </Button>
    </div>
  ) : (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        send({ action: "start", seconds: Number(minutes) * 60 });
      }}
    >
      <Label htmlFor={id}>Timer (minutes)</Label>
      <Input
        id={id}
        className="h-8 w-20"
        type="number"
        value={minutes}
        onChange={(event) => setMinutes(event.target.value)}
        min={1}
        max={MAX_PHASE_TIMER_SECONDS / 60}
        step={1}
        required
        disabled={disabled}
      />
      <Button type="submit" size="sm" variant="outline" disabled={disabled}>
        Start timer
      </Button>
    </form>
  );

  return (
    <section
      aria-label="Phase timer"
      className="flex flex-wrap items-center gap-2"
    >
      <output className="sr-only">
        {expired ? "Time is up" : timer && !timer.running ? "Timer paused" : ""}
      </output>
      {timer && (
        <div className="flex items-center gap-2 text-sm">
          {expired ? (
            <span className="font-semibold text-destructive" aria-hidden="true">
              Time is up
            </span>
          ) : (
            <>
              <span
                role="timer"
                aria-label="Time remaining"
                className="font-mono font-semibold tabular-nums"
              >
                {display}
              </span>
              {!timer.running && <span aria-hidden="true">Paused</span>}
            </>
          )}
        </div>
      )}
      {moderator &&
        (compact ? (
          <Popover>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                className="size-7"
                aria-label="Timer controls"
                disabled={disabled}
              >
                <Timer aria-hidden="true" />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" aria-label="Timer controls">
              {controls}
            </PopoverContent>
          </Popover>
        ) : (
          controls
        ))}
    </section>
  );
}
