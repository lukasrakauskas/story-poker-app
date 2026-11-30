import { useState } from "react";
import type { RetroRoom } from "shared/retrospective";
import type { RetroSession } from "../../../hooks/use-retro-socket";
import { Button } from "ui/components/button";
import { ActionEditor } from "./action-items";

export function LinkedActionEditor({
  room,
  kind,
  id,
  disabled,
  send,
}: {
  room: RetroRoom;
  kind: "group" | "note";
  id: string;
  disabled: boolean;
  send: RetroSession["send"];
}) {
  const [open, setOpen] = useState(false);
  return open ? (
    <ActionEditor
      room={room}
      disabled={disabled}
      send={send}
      source={{ kind, id }}
      onClose={() => setOpen(false)}
    />
  ) : (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={disabled}
      onClick={() => setOpen(true)}
    >
      Create action from {kind}
    </Button>
  );
}
