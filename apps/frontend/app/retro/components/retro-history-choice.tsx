"use client";

import { useState } from "react";
import type {
  RetroHistoryMode,
  RetroHistoryPolicy,
  RetroHistoryPreference,
  RetroHistoryRetention,
} from "../../../lib/retro-history";
import { Button } from "ui/components/button";
import { Label } from "ui/components/label";

const retentionOptions: { value: RetroHistoryRetention; label: string }[] = [
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
  { value: "90d", label: "90 days" },
  { value: "forever", label: "Until I delete it" },
];

const modes: { value: RetroHistoryMode; label: string }[] = [
  { value: "final-only", label: "Final result only" },
  { value: "recovery", label: "Progress and final result" },
  { value: "none", label: "Do not save" },
];

const selectClass =
  "h-8 rounded-md border border-input bg-background px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50";

export function RetroHistoryChoice({
  previous,
  onChoose,
}: {
  previous: RetroHistoryPreference | null;
  onChoose: (policy: RetroHistoryPolicy) => void;
}) {
  const [mode, setMode] = useState<RetroHistoryMode>(
    previous?.mode ?? "final-only"
  );
  const [retention, setRetention] = useState<RetroHistoryRetention>(
    previous?.retention ?? "30d"
  );

  return (
    <section
      aria-label="Keep a copy in this browser"
      className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-primary/40 bg-primary/5 p-3 text-sm"
    >
      <div className="flex items-center gap-2">
        <Label htmlFor="retro-history-mode">Keep a copy in this browser</Label>
        <select
          id="retro-history-mode"
          value={mode}
          onChange={(event) => setMode(event.target.value as RetroHistoryMode)}
          className={selectClass}
        >
          {modes.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
      </div>
      {mode !== "none" && (
        <div className="flex items-center gap-2">
          <Label htmlFor="retro-history-retention">for</Label>
          <select
            id="retro-history-retention"
            value={retention}
            onChange={(event) =>
              setRetention(event.target.value as RetroHistoryRetention)
            }
            className={selectClass}
          >
            {retentionOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      )}
      <Button
        type="button"
        size="sm"
        onClick={() => onChoose({ mode, retention })}
      >
        Confirm
      </Button>
      <p className="w-full text-xs text-muted-foreground">
        Anyone who uses this browser profile can read the copy.
      </p>
    </section>
  );
}
