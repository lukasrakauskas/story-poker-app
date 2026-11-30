import type { RetroActionSource, RetroRoom } from "shared/retrospective";
import { retroActionSourceInfo } from "../../../lib/retro-action-source";

export function ActionSourceLink({
  room,
  source,
  onFollow,
}: {
  room: RetroRoom;
  source: RetroActionSource;
  onFollow?: (anchor: string) => void;
}) {
  const { anchor, label, removed } = retroActionSourceInfo(room, source);
  return (
    <p className="mt-1 break-words text-xs text-muted-foreground">
      Source:{" "}
      {anchor ? (
        <a
          href={`#${anchor}`}
          className="underline underline-offset-4"
          onClick={
            onFollow
              ? (event) => {
                  event.preventDefault();
                  onFollow(anchor);
                }
              : undefined
          }
        >
          {label}
        </a>
      ) : (
        label
      )}
      {removed && ` (${removed} removed)`}
    </p>
  );
}
